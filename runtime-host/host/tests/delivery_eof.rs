#![recursion_limit = "512"]

use std::{
    fs,
    io::{BufReader, Read, Write},
    net::TcpListener,
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use openclaw::workspace::WorkspaceProjectionFixture;
use serde_json::{Value, json};

#[test]
fn delivery_host_completes_request_then_shuts_down_cleanly_on_stdin_eof() {
    let root = TestRoot::new();
    let (bootstrap, ports) = bootstrap(&root);
    let mut child = Command::new(env!("CARGO_BIN_EXE_runtime-host"))
        .env(
            "MATCHACLAW_RUNTIME_HOST_PORT",
            ports.runtime_host.to_string(),
        )
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("spawn runtime-host");
    let mut input = child.stdin.take().expect("runtime-host stdin");
    let output = child.stdout.take().expect("runtime-host stdout");
    let (frames, ready) = read_frames(output);
    write_frame(&mut input, &bootstrap);
    if ready.recv_timeout(Duration::from_secs(5)) != Ok(()) {
        let status = wait_for_exit(&mut child, Duration::from_secs(5));
        let mut stderr = String::new();
        child
            .stderr
            .take()
            .expect("runtime-host stderr")
            .read_to_string(&mut stderr)
            .expect("read runtime-host stderr");
        panic!("runtime-host exited before ready with {status}: {stderr}");
    }

    write_frame(
        &mut input,
        &json!({
            "version": 1,
            "type": "command",
            "id": "health-before-eof",
            "timeoutMs": 1_000,
            "command": { "name": "host.health" },
        }),
    );
    assert_eq!(
        frames.recv_timeout(Duration::from_secs(5)).unwrap()["id"],
        "health-before-eof"
    );
    for path in [
        "/api/workspace/files/read-text",
        "/api/workspace/files/binary",
        "/api/workspace/files/list-dir",
        "/api/workspace/files/write-text",
        "/api/workspace/media",
    ] {
        let port = ports.runtime_host;
        assert_eq!(post(port, path), 401);
    }

    drop(input);

    let status = wait_for_exit(&mut child, Duration::from_secs(5));
    let stderr = BufReader::new(child.stderr.take().expect("runtime-host stderr"))
        .bytes()
        .flatten()
        .collect::<Vec<_>>();
    assert!(
        status.success(),
        "runtime-host stderr: {}",
        String::from_utf8_lossy(&stderr)
    );
    let stderr = String::from_utf8_lossy(&stderr);
    assert!(
        !stderr.contains("runtime-host:"),
        "runtime-host stderr: {stderr}"
    );
    assert!(!stderr.contains("token"), "runtime-host stderr: {stderr}");
    assert!(
        !stderr.contains(&root.path("")),
        "runtime-host stderr: {stderr}"
    );
}

fn post(port: u16, path: &str) -> u16 {
    let mut stream = std::net::TcpStream::connect(("127.0.0.1", port)).expect("connect transport");
    stream
        .set_read_timeout(Some(Duration::from_secs(5)))
        .expect("set response timeout");
    stream
        .write_all(
            format!("POST {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 2\r\n\r\n{{}}")
                .as_bytes(),
        )
        .expect("write transport request");
    let mut response = String::new();
    stream
        .read_to_string(&mut response)
        .expect("read transport response");
    response
        .split_whitespace()
        .nth(1)
        .expect("response status")
        .parse()
        .expect("numeric response status")
}

fn read_frames(
    mut output: impl Read + Send + 'static,
) -> (mpsc::Receiver<Value>, mpsc::Receiver<()>) {
    let (frames_sender, frames) = mpsc::channel();
    let (ready_sender, ready) = mpsc::channel();
    thread::spawn(move || {
        loop {
            let mut length = [0_u8; 4];
            if output.read_exact(&mut length).is_err() {
                return;
            }
            let mut body = vec![0_u8; u32::from_be_bytes(length) as usize];
            if output.read_exact(&mut body).is_err() {
                return;
            }
            let frame: Value = serde_json::from_slice(&body).expect("runtime-host control output");
            if frame["type"] == "ready" {
                let _ = ready_sender.send(());
            } else if frame["type"] == "outcome" && frames_sender.send(frame).is_err() {
                return;
            }
        }
    });
    (frames, ready)
}

fn write_frame(input: &mut impl Write, value: &Value) {
    let body = serde_json::to_vec(value).expect("serialize control frame");
    input
        .write_all(&(body.len() as u32).to_be_bytes())
        .expect("write control frame length");
    input.write_all(&body).expect("write control frame body");
    input.flush().expect("flush control frame");
}

fn wait_for_exit(child: &mut std::process::Child, timeout: Duration) -> std::process::ExitStatus {
    let deadline = Instant::now() + timeout;
    loop {
        if let Some(status) = child.try_wait().expect("observe runtime-host exit") {
            return status;
        }
        assert!(
            Instant::now() < deadline,
            "runtime-host did not exit after stdin EOF"
        );
        thread::sleep(Duration::from_millis(10));
    }
}

struct TestRoot {
    path: std::path::PathBuf,
    openclaw: WorkspaceProjectionFixture,
}

impl TestRoot {
    fn new() -> Self {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock must follow Unix epoch")
            .as_nanos();
        let path = std::env::temp_dir().join(format!("runtime-host-delivery-eof-{nanos}"));
        fs::create_dir_all(&path).expect("create test root");
        fs::create_dir_all(path.join("work")).expect("create work directory");
        fs::create_dir_all(path.join("matcha-storage")).expect("create storage directory");
        fs::create_dir_all(path.join("subagent-templates")).expect("create template directory");
        Self {
            openclaw: WorkspaceProjectionFixture::install(&path),
            path,
        }
    }

    fn path(&self, name: &str) -> String {
        self.path.join(name).to_string_lossy().into_owned()
    }
}

impl Drop for TestRoot {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

fn bootstrap(root: &TestRoot) -> (Value, DeliveryPorts) {
    let ports = delivery_ports();
    let root_path = root.path.to_string_lossy();
    let mut bootstrap = json!({
        "version": 1,
        "appVersion": "test",
        "appLogDir": root.path("userdata-logs"),
        "runtimeHostStateDir": root.path("runtime-host-state"),
        "productStateDir": root.path("state"),
        "runtimeLocalDir": root.path("runtime-local"),
        "searxngResourcesDir": root.path("searxng"),
        "runtimeHostMcpExecutable": format!("{root_path}/missing-runtime-host"),
        "parentCallbackBaseUrl": "http://127.0.0.1:1",
        "parentCallbackDispatchToken": "test-parent-dispatch-token",
        "deliveryVerificationKey": "MCowBQYDK2VwAyEAI3qD__Jv49yWsjljbNRbVm11047IMl5xFBflSPOROKE",
        "runtimeHostTransportPort": ports.runtime_host,
        "matcha": {
            "bunExecutable": format!("{root_path}/missing-bun"),
            "entry": format!("{root_path}/missing-entry"),
            "workingDirectory": root.path("work"),
            "storageRoot": root.path("matcha-storage"),
            "port": ports.matcha,
        },
        "openClaw": {
            "electronImage": format!("{root_path}/missing-electron"),
            "workingDirectory": root.path("work"),
            "openclawDir": root.openclaw.openclaw_dir(),
            "managedPluginRoot": root.path("openclaw-plugins"),
            "companionSkillSourceRoot": root.path("resources/skills/plugin-companion-skills"),
            "subagentTemplateDir": root.path("subagent-templates"),
            "entry": root.openclaw.openclaw_dir().join("openclaw.mjs"),
            "stateDir": root.path("state"),
            "port": ports.openclaw,
        },
    });
    #[cfg(windows)]
    {
        bootstrap["matcha"]["gitBash"] = Value::String(format!("{root_path}/missing-git-bash"));
    }
    #[cfg(unix)]
    {
        bootstrap["guardianExecutable"] = Value::String(format!("{root_path}/missing-guardian"));
    }
    (bootstrap, ports)
}

struct DeliveryPorts {
    runtime_host: u16,
    matcha: u16,
    openclaw: u16,
}

fn delivery_ports() -> DeliveryPorts {
    let mut ports = Vec::with_capacity(3);
    while ports.len() < 3 {
        let listener = TcpListener::bind("127.0.0.1:0").expect("reserve delivery port");
        let port = listener.local_addr().expect("delivery port address").port();
        drop(listener);
        if !ports.contains(&port) {
            ports.push(port);
        }
    }
    DeliveryPorts {
        runtime_host: ports[0],
        matcha: ports[1],
        openclaw: ports[2],
    }
}

#[cfg(all(windows, target_arch = "x86_64"))]
#[tokio::test]
#[ignore = "requires the built Windows x64 Matcha App Server, CLI, Bun and Git Bash"]
async fn matcha_history_resolves_original_media_over_host_http() {
    use base64::{
        Engine as _,
        engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD},
    };
    use ed25519_dalek::{Signer as _, SigningKey};
    use futures_util::FutureExt as _;
    use matcha_agent::{client::Client, lifecycle::secret::Secret};
    use platform::{capability::CapabilityDecisionVerifier, state_dir::CanonicalStateDir};
    use runtime_host::{
        AppInput, HostInput, MatchaAgentInput, OpenClawInput, RuntimeObservationConfig,
    };
    use sha2::{Digest, Sha256};
    use std::{path::Path, sync::Arc};
    use tokio::{
        io::{AsyncReadExt, DuplexStream, duplex},
        time::timeout,
    };
    use uuid::Uuid;
    use zeroize::Zeroizing;

    const PNG: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==";
    const AGENT: &str = "historical-media";
    let root = TestRoot::new();
    let project = Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(2)
        .unwrap();
    let server = project.join("matcha-agent/app-server/dist/win32-x64/matcha-app-server.exe");
    let bun = project.join("resources/bin/win32-x64/bun.exe");
    let cli = project.join("matcha-agent/dist/cli-bun.js");
    let git_bash = project.join("resources/bin/win32-x64/git-for-windows/bin/bash.exe");
    for artifact in [&server, &bun, &cli, &git_bash] {
        assert!(
            artifact.is_file(),
            "missing native fixture artifact: {}",
            artifact.display()
        );
    }

    // Keep the provider destination local if the CLI unexpectedly tries a model.
    let provider = TcpListener::bind("127.0.0.1:0").unwrap();
    let ports = delivery_ports();
    let runtime_state_dir = root.path.join("runtime-host-state");
    let product_state_dir = root.path.join("state");
    let state = CanonicalStateDir::provision(product_state_dir.clone()).unwrap();
    let mut desired = settings::DesiredState::open(state.as_path()).unwrap();
    assert_eq!(
        desired.replace(
            "fixture-no-openclaw-autostart".into(),
            settings::Desired::try_new(
                settings::BrowserMode::Off,
                settings::ProxyDesired::default(),
                false,
                false
            )
            .unwrap(),
        ),
        (1, None),
    );
    drop(desired);
    let bearer = Uuid::new_v4().to_string();
    let host = HostInput {
        matcha: MatchaAgentInput {
            server_executable: server,
            cli_executable: bun,
            cli_args: vec![cli.to_string_lossy().into_owned()],
            working_directory: root.path.join("work"),
            storage_root: root.path.join("matcha-storage"),
            port: ports.matcha,
            world_runtime_host: None,
            git_bash,
        },
        matcha_secret: Secret::new(bearer.clone()).unwrap(),
        open_claw: OpenClawInput {
            runtime_host_mcp_executable: env!("CARGO_BIN_EXE_runtime-host").into(),
            runtime_host_mcp_state_dir: runtime_state_dir.clone(),
            electron_image: root.path.join("missing-electron"),
            working_directory: root.path.join("work"),
            openclaw_dir: root.openclaw.openclaw_dir().to_owned(),
            companion_skill_source_root: root.path.join("companion-skills"),
            managed_plugin_root: root.path.join("openclaw-plugins"),
            subagent_template_dir: root.path.join("subagent-templates"),
            entry: root.openclaw.openclaw_dir().join("openclaw.mjs"),
            state_dir: state,
            port: ports.openclaw,
            sealed_endpoint: None,
            sealed_token: None,
            world_runtime_host: None,
            client_metadata: openclaw::gateway::client::GatewayClientMetadata::try_new(
                "test".into(),
                std::env::consts::OS.into(),
            )
            .unwrap(),
            report_diagnostic: Arc::new(|_| {}),
        },
        open_claw_secret: openclaw::gateway::auth::GatewaySecret::new(
            "fixture-unused-openclaw-secret".into(),
        )
        .unwrap(),
        organization_store: organization::open_organization_store(&runtime_state_dir).unwrap(),
        runtime_state_dir,
        product_state_dir,
        runtime_local_dir: root.path.join("runtime-local"),
        world_postgres: None,
        world_storage_targets: Vec::new(),
        world_source_access: None,
        initial_world: None,
        world_peer_endpoint: None,
        searxng_resources_dir: root.path.join("searxng"),
        app_log_dir: root.path.join("userdata-logs"),
        parent_callback_base_url: "http://127.0.0.1:1".into(),
        parent_callback_dispatch_token: "fixture-unused-parent-token".into(),
        runtime_observation: RuntimeObservationConfig::off(),
    };
    let native = Client::new(
        ([127, 0, 0, 1], ports.matcha).into(),
        Arc::new(Secret::new(bearer).unwrap()),
    );
    let mut key = Zeroizing::new([0_u8; 32]);
    getrandom::fill(key.as_mut()).unwrap();
    let signer = SigningKey::from_bytes(&key);
    let mut public_key = b"\x30\x2a\x30\x05\x06\x03\x2b\x65\x70\x03\x21\0".to_vec();
    public_key.extend_from_slice(signer.verifying_key().as_bytes());
    let verifier =
        CapabilityDecisionVerifier::try_new(&URL_SAFE_NO_PAD.encode(public_key)).unwrap();
    let (parent_input, control_input) = duplex(8 * 1024);
    let (control_output, mut parent_output) = duplex(8 * 1024);
    let host_port = ports.runtime_host;
    let service = tokio::spawn(runtime_host::run_app_service(AppInput {
        host,
        verifier,
        provider_credential_resolver: None,
        webhook_token: organization::WebhookToken::try_new(
            "mctwh_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        )
        .unwrap(),
        runtime_host_transport_port: host_port,
        control_input,
        control_output,
    }));
    async fn read_control(output: &mut DuplexStream) -> Value {
        let length = output.read_u32().await.expect("control frame length") as usize;
        assert!((1..=1024 * 1024).contains(&length));
        let mut body = vec![0; length];
        output
            .read_exact(&mut body)
            .await
            .expect("control frame body");
        serde_json::from_slice(&body).expect("control frame JSON")
    }
    let (signal_ready, ready) = tokio::sync::oneshot::channel();
    let output = tokio::spawn(async move {
        assert_eq!(
            read_control(&mut parent_output).await,
            json!({"version": 1, "type": "ready"})
        );
        loop {
            let event = read_control(&mut parent_output).await;
            if event["event"]["type"] == "matcha.lifecycle" && event["event"]["ready"] == true {
                let _ = signal_ready.send(());
                break;
            }
        }
        tokio::io::copy(&mut parent_output, &mut tokio::io::sink())
            .await
            .unwrap();
    });

    let check = std::panic::AssertUnwindSafe(timeout(Duration::from_secs(75), async {
        ready.await.expect("Host must report Matcha ready");
        let http = reqwest::Client::builder().no_proxy().redirect(reqwest::redirect::Policy::none()).build().unwrap();
        let post = async |[path, scope, capability, subject]: [&str; 4], body: Value| {
            let payload = URL_SAFE_NO_PAD.encode(serde_json::to_vec(&json!({
                "version": 1, "principal": "historical-media-fixture", "endpoint": path,
                "scope": scope, "capability": capability, "subject": subject,
                "expiresAt": chrono::Utc::now().timestamp_millis() + 30_000,
                "correlation": Uuid::new_v4().to_string(), "revision": "fixture",
            })).unwrap());
            let signed = format!("capability-decision.v1.{payload}");
            let signature = URL_SAFE_NO_PAD.encode(signer.sign(signed.as_bytes()).to_bytes());
            let response = http.post(format!("http://127.0.0.1:{host_port}{path}"))
                .bearer_auth(format!("{signed}.{signature}"))
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .body(serde_json::to_vec(&body).unwrap())
                .send().await.unwrap();
            assert_eq!(response.status(), reqwest::StatusCode::OK, "{path}");
            serde_json::from_slice::<Value>(&response.bytes().await.unwrap()).unwrap()
        };

        native.call("providers.set", json!({"id": AGENT, "provider": {
            "kind": "firstParty", "baseUrl": format!("http://{}", provider.local_addr().unwrap()),
        }})).await.expect("set loopback-only provider");
        native.call("agents.create", json!({"agentId": AGENT, "definition": {
            "name": "Historical media fixture", "provider": AGENT, "tools": [],
            "settings": {"autoMemoryEnabled": false},
        }})).await.expect("create isolated fixture agent");
        let id = Uuid::new_v4().to_string();
        let session = json!({"sessionId": id});
        native.call("sessions.create", json!({"agentId": AGENT, "sessionId": id}))
            .await.expect("create fixture session");
        native.call("sessions.rename", json!({"sessionId": id, "title": "Historical media fixture"}))
            .await.expect("name the session before its first input");
        // The native dispatcher recognizes a local command only in the trailing text block.
        let submitted = native.call("runs.submit", json!({"sessionId": id, "content": [
            {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": PNG}},
            {"type": "text", "text": "/version"},
        ]})).await.expect("submit the local command with the PNG");
        let run_id = submitted["runId"].as_str().expect("native run id");
        let run = loop {
            let run = native.call("runs.get", json!({"runId": run_id})).await.expect("read native run");
            if !matches!(run["status"].as_str(), Some("queued" | "starting" | "running")) {
                break run;
            }
            tokio::time::sleep(Duration::from_millis(50)).await;
        };
        assert_eq!(run["status"], "succeeded", "native Run reason: {:?}", run["reason"].as_str());
        assert_eq!(run["result"]["duration_api_ms"], 0);
        assert_eq!(run["result"]["modelUsage"], json!({}));
        assert!(run["result"]["result"].as_str().is_some_and(|text| {
            text.split_once('.').is_some_and(|(major, _)| !major.is_empty() && major.bytes().all(|byte| byte.is_ascii_digit()))
        }), "expected the local version result");
        let closed = native.call("sessions.close", session).await.expect("close the fixture CLI");
        assert_eq!(closed["status"], "closed");

        let session_key = format!("matcha-agent:{AGENT}:{id}");
        let endpoint = json!({"kind": "native-runtime", "runtimeAdapterId": "matcha-agent", "runtimeInstanceId": "local"});
        let identity = json!({"endpoint": endpoint, "agentId": AGENT, "sessionKey": session_key});
        let window = post(["/api/sessions/window", "sessions:read", "session.management", "session-timeline"], json!({
            "id": "session.management", "operationId": "sessions.window",
            "scope": {"kind": "session", "identity": identity}, "target": {"kind": "session", "identity": identity},
            "input": {"sessionKey": session_key, "sessionIdentity": identity, "endpointSessionId": id, "mode": "latest"},
        })).await;
        assert_eq!(window["identity"], identity);
        assert_eq!(window["endpointSessionId"], id);
        let items = &window["items"];
        let mut media = items["complete"].as_array().or_else(|| items["incomplete"]["facts"].as_array())
            .expect("persisted session items").iter()
            .filter(|item| item["kind"] == "userMessage")
            .filter_map(|item| item["content"].as_array()).flatten()
            .filter(|content| content["kind"] == "media");
        let item = media.next().expect("the native history must project the PNG");
        assert!(media.next().is_none());
        assert_eq!(item["mediaType"], "image/png");
        let reference = item["reference"].as_str().filter(|value| value.starts_with("ma-media:1:"))
            .expect("opaque historical media reference, not a staged attachment");
        let resolved = post(["/api/workspace/media", "workspace-media:read", "media.resolve", "workspace-media"], json!({
            "id": "workspace.media", "operationId": "media.resolve",
            "scope": {"kind": "session", "endpoint": endpoint, "sessionKey": session_key},
            "target": {"kind": "workspace-media"},
            "input": {"endpoint": endpoint, "sessionKey": session_key, "reference": reference},
        })).await;
        assert_eq!(resolved.as_object().map(|body| body.len()), Some(1));
        let bytes = STANDARD.decode(resolved["data"].as_str().expect("original media data")).unwrap();
        assert!(bytes == STANDARD.decode(PNG).unwrap(), "original PNG bytes differ");
        let deleted = native.call("sessions.delete", json!({"sessionId": id, "expectedAgentId": AGENT}))
            .await.expect("delete only the owned fixture session");
        assert_eq!(deleted["cleanupComplete"], true);
        println!("historical media: session={id} mime=image/png bytes={} sha256={:x} cleanup=complete", bytes.len(), Sha256::digest(&bytes));
    })).catch_unwind().await;

    let disconnected = native.shutdown().await;
    drop(parent_input);
    timeout(Duration::from_secs(20), service)
        .await
        .expect("Host must stop on EOF")
        .expect("Host task must not panic")
        .expect("Host must shut down cleanly");
    output.await.unwrap();
    disconnected.expect("close the fixture's native client");
    match check {
        Ok(result) => result.expect("historical media verification timed out"),
        Err(panic) => std::panic::resume_unwind(panic),
    }
}
