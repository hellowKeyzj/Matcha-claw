use foundation::execution::OwnerRuntimeHandle;
use platform::call::{CallId, CallReceipt, CallRecorder, CallStatus};
use platform::endpoint::runtime_address::RuntimeEndpoint;
use tokio::sync::oneshot;

use crate::{
    application::{
        commands::{CronCommand, CronQuery, MutationCommand},
        results::{MutationResults, ResultRead, ResultSubject},
    },
    call::{CronCall, CronCallDetail, Outcome},
    model::{CronHistoryCommand, CronHistoryOutcome, CronTriggerResult},
    ports::CronRequestAdmissionClosed,
    projection::ListResult,
};

#[derive(Clone)]
pub struct CronHandle {
    owner: OwnerRuntimeHandle<CronCommand, CronQuery>,
    recorder: Option<CallRecorder>,
    results: MutationResults,
}

impl CronHandle {
    pub(crate) fn new(
        owner: OwnerRuntimeHandle<CronCommand, CronQuery>,
        results: MutationResults,
    ) -> Self {
        Self {
            owner,
            recorder: None,
            results,
        }
    }

    pub(crate) fn with_call_recorder(mut self, recorder: CallRecorder) -> Self {
        self.recorder = Some(recorder);
        self
    }

    pub(crate) async fn list(&self, endpoint: RuntimeEndpoint) -> Result<ListResult, ()> {
        let call = CronCall::begin(self.recorder.as_ref(), "list", CronCallDetail::default()).await;
        self.request_query(call.clone(), |reply| CronQuery::List {
            endpoint,
            call,
            reply,
        })
        .await
    }

    pub(crate) async fn load_history(
        &self,
        endpoint: RuntimeEndpoint,
        command: CronHistoryCommand,
    ) -> Result<CronHistoryOutcome, ()> {
        let mut detail = CronCallDetail::job(command.job_id());
        detail.history_limit = Some(command.limit());
        let call = CronCall::begin(self.recorder.as_ref(), "history", detail).await;
        self.request_query(call.clone(), |reply| CronQuery::LoadHistory {
            endpoint,
            command,
            call,
            reply,
        })
        .await
    }

    pub(crate) async fn admit(
        &self,
        command: MutationCommand,
        principal: String,
        endpoint: RuntimeEndpoint,
    ) -> Result<CallReceipt, ()> {
        let mut call = CronCall::begin(
            Some(self.recorder.as_ref().ok_or(())?),
            command.kind().command(),
            command.detail(),
        )
        .await
        .ok_or(())?;
        let id = call.id().clone();
        let subject = ResultSubject {
            principal,
            endpoint: endpoint.clone(),
            command: command.kind(),
            job_id: command.job_id().map(str::to_owned),
        };
        if self.results.reserve(id.clone(), subject).is_err() {
            call.finish(CallStatus::Rejected, Outcome::Unavailable)
                .await;
            return Err(());
        }
        if self
            .owner
            .try_send_command(CronCommand::Mutate {
                endpoint,
                command,
                call: call.clone(),
            })
            .is_err()
        {
            self.results.remove(&id);
            call.finish(CallStatus::Rejected, Outcome::Unavailable)
                .await;
            return Err(());
        }
        call.accepted().await.map_err(|_| ())
    }

    pub(crate) fn read_result(&self, id: &CallId, subject: &ResultSubject) -> ResultRead {
        self.results.read(id, subject)
    }

    pub(crate) async fn trigger(
        &self,
        endpoint: RuntimeEndpoint,
        job_id: String,
    ) -> Result<Result<CronTriggerResult, CronRequestAdmissionClosed>, ()> {
        let mut call = CronCall::begin(
            self.recorder.as_ref(),
            "trigger",
            CronCallDetail::job(&job_id),
        )
        .await
        .ok_or(())?;
        let (reply, response) = oneshot::channel();
        if self
            .owner
            .send_command(CronCommand::Trigger {
                endpoint,
                job_id,
                call: call.clone(),
                reply,
            })
            .await
            .is_err()
        {
            call.finish(CallStatus::Rejected, Outcome::Unavailable)
                .await;
            return Err(());
        }
        drop(call);
        // After enqueue, losing the reply cannot establish that the Run was not submitted.
        Ok(response
            .await
            .unwrap_or(Ok(CronTriggerResult::OutcomeUnknown)))
    }

    pub(crate) async fn cancel_operations(&self) -> Result<(), ()> {
        let (reply, response) = oneshot::channel();
        self.owner
            .send_command(CronCommand::CancelOperations { reply })
            .await
            .map_err(|_| ())?;
        response.await.map_err(|_| ())
    }

    async fn request_query<T>(
        &self,
        mut call: Option<CronCall>,
        query: impl FnOnce(oneshot::Sender<T>) -> CronQuery,
    ) -> Result<T, ()> {
        let (reply, response) = oneshot::channel();
        if self.owner.send_query(query(reply)).await.is_err() {
            if let Some(call) = &mut call {
                call.finish(CallStatus::Rejected, Outcome::Unavailable)
                    .await;
            }
            return Err(());
        }
        response.await.map_err(|_| ())
    }
}
