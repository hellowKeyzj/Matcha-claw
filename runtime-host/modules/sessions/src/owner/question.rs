use super::actor::{SessionLane, SessionShared};
use crate::{
    ports::RuntimeOperationFailure,
    question::{
        PendingQuestionsCommand, PendingQuestionsOutcome, QuestionDelivery, SessionQuestionCommand,
        SessionQuestionOutcome, supports_identity,
    },
};

impl SessionLane {
    pub(super) async fn handle_pending_questions(
        &self,
        shared: &SessionShared,
        command: PendingQuestionsCommand,
    ) -> PendingQuestionsOutcome {
        if command.validate().is_err() {
            return PendingQuestionsOutcome::TargetRejected;
        }
        if !supports_identity(&command.identity) {
            return PendingQuestionsOutcome::Unsupported;
        }
        if shared.resolve_matcha_session_id(
            &command.identity,
            Some(&command.endpoint_session_id),
            self.state.as_ref(),
        ).is_err() {
            return PendingQuestionsOutcome::TargetRejected;
        }
        let driver = match shared.running_session_driver(
            platform::endpoint::runtime_address::RuntimeEndpoint::try_new(
                command.identity.provider().as_str(),
                &command.identity.endpoint.runtime_instance_id,
            )
            .ok(),
        ) {
            Ok(driver) => driver,
            Err(failure) => return pending_failure(failure),
        };
        let Some(ops) = driver.session_ops() else {
            return PendingQuestionsOutcome::Unsupported;
        };
        let native_id = command.endpoint_session_id.clone();
        let outcome = ops.pending_questions(command).await;
        match outcome {
            PendingQuestionsOutcome::Listed { questions } => {
                let mut targets = std::collections::BTreeSet::new();
                if questions.iter().any(|question| {
                    question.target.session_id != native_id
                        || question.validate().is_err()
                        || !targets.insert((
                            &question.target.instance_id,
                            &question.target.native_request_id,
                        ))
                }) {
                    return PendingQuestionsOutcome::Unknown;
                }
                PendingQuestionsOutcome::Listed { questions }
            }
            outcome => outcome,
        }
    }

    pub(super) async fn handle_question(
        &self,
        shared: &SessionShared,
        command: SessionQuestionCommand,
    ) -> SessionQuestionOutcome {
        if command.validate().is_err() {
            return SessionQuestionOutcome::rejected();
        }
        if !supports_identity(&command.identity) {
            return SessionQuestionOutcome::Unsupported;
        }
        if shared
            .resolve_matcha_session_id(
                &command.identity,
                Some(&command.target.session_id),
                self.state.as_ref(),
            )
            .is_err()
        {
            return SessionQuestionOutcome::rejected();
        }
        let driver = match shared.running_session_driver(
            platform::endpoint::runtime_address::RuntimeEndpoint::try_new(
                command.identity.provider().as_str(),
                &command.identity.endpoint.runtime_instance_id,
            )
            .ok(),
        ) {
            Ok(driver) => driver,
            Err(failure) => {
                return match pending_failure(failure) {
                    PendingQuestionsOutcome::Unsupported => SessionQuestionOutcome::Unsupported,
                    PendingQuestionsOutcome::TargetRejected => SessionQuestionOutcome::rejected(),
                    PendingQuestionsOutcome::Unknown => SessionQuestionOutcome::Unknown {
                        receipt: None,
                        response_attempt_delivery: Some(QuestionDelivery::NotSent),
                    },
                    _ => SessionQuestionOutcome::Unavailable {
                        receipt: None,
                        response_attempt_delivery: Some(QuestionDelivery::NotSent),
                    },
                };
            }
        };
        let Some(ops) = driver.session_ops() else {
            return SessionQuestionOutcome::Unsupported;
        };
        let target = command.target.clone();
        let outcome = ops.respond_to_question(command).await;
        if outcome
            .receipt()
            .is_some_and(|receipt| receipt.target != target || receipt.validate().is_err())
        {
            return SessionQuestionOutcome::unknown();
        }
        if matches!(&outcome, SessionQuestionOutcome::Responded { receipt } if receipt.delivery != QuestionDelivery::Sent)
        {
            return SessionQuestionOutcome::unknown();
        }
        outcome
    }
}

fn pending_failure(failure: RuntimeOperationFailure) -> PendingQuestionsOutcome {
    match failure {
        RuntimeOperationFailure::Unsupported => PendingQuestionsOutcome::Unsupported,
        RuntimeOperationFailure::TargetRejected => PendingQuestionsOutcome::TargetRejected,
        RuntimeOperationFailure::Unknown => PendingQuestionsOutcome::Unknown,
        RuntimeOperationFailure::Unavailable | RuntimeOperationFailure::HistoryRetryPending => {
            PendingQuestionsOutcome::Unavailable
        }
    }
}
