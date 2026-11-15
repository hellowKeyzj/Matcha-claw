use reqwest::{Client, RequestBuilder, Url};
use serde_json::{Value, json};

use crate::{ProviderModel, llm_client::LlmCredential};

use super::{
    Capabilities, Failure, ImageInput, Kind, MAX_OUTPUT_BYTES, Output, RemoteVideo, Request,
    VideoStatus, wire,
};

// Current native API, not legacy /v1/videos/image2video or an OpenAI-compatible API:
// https://kling.ai/document-api/api/get-started/authentication
// https://kling.ai/document-api/api/video/2-5-turbo/image-to-video
// https://kling.ai/document-api/api/video/2-6/image-to-video
pub(super) fn capabilities(model: &ProviderModel, kind: Kind) -> Result<Capabilities, Failure> {
    if kind != Kind::Video
        || !matches!(model.model_id(), "kling-2.5-turbo" | "kling-2.6")
        || model.quality().is_some()
        || model.aspect_ratio().is_some()
        || model
            .resolution()
            .is_some_and(|size| !matches!(size, "720p" | "1080p"))
    {
        return Err(Failure::Unsupported);
    }
    Ok(Capabilities {
        max_images: 2,
        image_inputs: Some(vec![ImageInput::FirstFrame, ImageInput::FirstLastFrame]),
        max_count: 1,
        mask: false,
        endpoint_validates_options: false,
        pixel_size: false,
        pixel_size_limits: None,
        sizes: Some(vec!["720p".into(), "1080p".into()]),
        durations_seconds: Some(vec![5, 10]),
        storyboard: false,
    })
}

pub(super) fn validate(model: &ProviderModel, request: &Request) -> Result<(), Failure> {
    capabilities(model, request.kind)?;
    let size = request.size.as_deref().or(model.resolution());
    if !(1..=2).contains(&request.images.len())
        || request.image_input == Some(ImageInput::Reference)
        || request.mask.is_some()
        || request.audio.is_some()
        || request.voice.is_some()
        || request.language.is_some()
        || request.count.unwrap_or(1) != 1
        || request.duration_seconds.is_some_and(|seconds| !matches!(seconds, 5 | 10))
        || size.is_some_and(|size| !matches!(size, "720p" | "1080p"))
        // Both models require 1080p for first-and-last frames. Never silently upgrade a paid tier.
        || request.images.len() == 2 && size != Some("1080p")
        || request.images.iter().any(|image| !matches!(image.mime_type.as_str(), "image/png" | "image/jpeg"))
    {
        return Err(Failure::Unsupported);
    }
    if request.prompt.chars().count() > 2500 {
        return Err(Failure::InvalidRequest);
    }
    Ok(())
}

pub(super) async fn submit_video(
    client: &Client,
    endpoint: &Url,
    credential: &LlmCredential,
    model: &ProviderModel,
    request: Request,
) -> Result<RemoteVideo, Failure> {
    let mut contents = vec![json!({"type": "prompt", "text": request.prompt})];
    for (index, image) in request.images.iter().enumerate() {
        contents.push(json!({
            "type": if index == 0 { "first_frame" } else { "last_frame" },
            "url": image.data,
        }));
    }
    let mut settings = json!({});
    if model.model_id() == "kling-2.6" {
        settings["audio"] = json!("off");
    }
    if let Some(seconds) = request.duration_seconds {
        settings["duration"] = json!(seconds);
    }
    if let Some(size) = request.size.as_deref().or(model.resolution()) {
        settings["resolution"] = json!(size);
    }
    let response = api_json(wire::json_body(
        client
            .post(wire::resource(
                endpoint,
                &["image-to-video", model.model_id()],
            )?)
            .bearer_auth(credential.token()),
        json!({"contents": contents, "settings": settings}),
    )?)
    .await?;
    observation(response.get("data").ok_or(Failure::InvalidResponse)?)
}

pub(super) async fn query_video(
    client: &Client,
    endpoint: &Url,
    credential: &LlmCredential,
    id: &str,
) -> Result<RemoteVideo, Failure> {
    observation(&query(client, endpoint, credential, id).await?)
}

pub(super) async fn collect_video(
    client: &Client,
    endpoint: &Url,
    credential: &LlmCredential,
    id: &str,
) -> Result<Output, Failure> {
    let task = query(client, endpoint, credential, id).await?;
    match observation(&task)?.status {
        VideoStatus::Completed => {}
        VideoStatus::Failed => return Err(Failure::GenerationFailed),
        VideoStatus::Queued | VideoStatus::InProgress => return Err(Failure::InvalidRequest),
        VideoStatus::Unknown => return Err(Failure::InvalidResponse),
    }
    let outputs = task
        .get("outputs")
        .and_then(Value::as_array)
        .filter(|outputs| outputs.len() == 1)
        .ok_or(Failure::InvalidResponse)?;
    if outputs[0].get("type").and_then(Value::as_str) != Some("video") {
        return Err(Failure::InvalidResponse);
    }
    let url = outputs[0]
        .get("url")
        .and_then(Value::as_str)
        .ok_or(Failure::InvalidResponse)?;
    let mut remaining = MAX_OUTPUT_BYTES;
    let output = wire::download(client, url, &mut remaining).await?;
    if output.mime_type != "video/mp4" {
        return Err(Failure::InvalidResponse);
    }
    Ok(Output {
        outputs: vec![output],
    })
}

async fn query(
    client: &Client,
    endpoint: &Url,
    credential: &LlmCredential,
    id: &str,
) -> Result<Value, Failure> {
    if !is_remote_id(id) {
        return Err(Failure::InvalidRequest);
    }
    let mut url = wire::resource(endpoint, &["tasks"])?;
    url.query_pairs_mut().append_pair("task_ids", id);
    let mut response = api_json(client.get(url).bearer_auth(credential.token())).await?;
    let tasks = response
        .get_mut("data")
        .and_then(Value::as_array_mut)
        .filter(|tasks| tasks.len() == 1)
        .ok_or(Failure::InvalidResponse)?;
    let task = tasks[0].take();
    if observation(&task)?.id != id {
        return Err(Failure::InvalidResponse);
    }
    Ok(task)
}

fn observation(task: &Value) -> Result<RemoteVideo, Failure> {
    let id = task
        .get("id")
        .and_then(Value::as_str)
        .filter(|id| is_remote_id(id))
        .ok_or(Failure::InvalidResponse)?;
    let status = match task.get("status").and_then(Value::as_str) {
        Some("submitted") => VideoStatus::Queued,
        Some("processing") => VideoStatus::InProgress,
        Some("succeeded") => VideoStatus::Completed,
        Some("failed") => VideoStatus::Failed,
        Some(_) => VideoStatus::Unknown,
        None => return Err(Failure::InvalidResponse),
    };
    Ok(RemoteVideo {
        id: id.to_owned(),
        status,
        progress: None,
    })
}

pub(super) fn is_remote_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 256
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
}

async fn api_json(request: RequestBuilder) -> Result<Value, Failure> {
    let response = wire::json(request, 256 * 1024).await?;
    match response.get("code").and_then(Value::as_u64) {
        Some(0) => Ok(response),
        Some(1000..=1004) => Err(Failure::Authentication),
        Some(1103 | 1300 | 1301 | 1304) => Err(Failure::PermissionDenied),
        Some(1100..=1102 | 1302 | 1303) => Err(Failure::RateLimited),
        Some(1200..=1203) => Err(Failure::Unsupported),
        Some(5002) => Err(Failure::Deadline),
        Some(_) => Err(Failure::ProviderUnavailable),
        None => Err(Failure::InvalidResponse),
    }
}
