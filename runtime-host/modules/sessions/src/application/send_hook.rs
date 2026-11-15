use std::{future::Future, pin::Pin, sync::Arc};

use super::send::{SessionSendCommand, SessionSendOutcome};

pub type SessionSendHookFuture<'a> =
    Pin<Box<dyn Future<Output = Result<SessionSendHookPrepared, ()>> + Send + 'a>>;

pub trait SessionSendHook: Send + Sync {
    fn before_send<'a>(
        &'a self,
        command: SessionSendCommand,
        now_millis: u64,
    ) -> SessionSendHookFuture<'a>;
}

pub trait SessionSendHookState: Send {
    fn after_send<'a>(
        self: Box<Self>,
        outcome: &'a SessionSendOutcome,
    ) -> Pin<Box<dyn Future<Output = Result<(), ()>> + Send + 'a>>;
}

pub struct SessionSendHookPrepared {
    pub command: SessionSendCommand,
    state: Option<Box<dyn SessionSendHookState>>,
}

impl SessionSendHookPrepared {
    pub fn unchanged(command: SessionSendCommand) -> Self {
        Self {
            command,
            state: None,
        }
    }

    pub fn with_state(command: SessionSendCommand, state: Box<dyn SessionSendHookState>) -> Self {
        Self {
            command,
            state: Some(state),
        }
    }
}

pub struct PreparedSessionSend {
    command: SessionSendCommand,
    states: Vec<Box<dyn SessionSendHookState>>,
}

impl PreparedSessionSend {
    pub fn into_parts(self) -> (SessionSendCommand, Vec<Box<dyn SessionSendHookState>>) {
        (self.command, self.states)
    }
}

#[derive(Clone, Default)]
pub struct SessionSendHookSet {
    hooks: Arc<[Arc<dyn SessionSendHook>]>,
}

impl SessionSendHookSet {
    pub fn new(hooks: Vec<Arc<dyn SessionSendHook>>) -> Self {
        Self {
            hooks: hooks.into(),
        }
    }

    pub async fn prepare(
        &self,
        mut command: SessionSendCommand,
        now_millis: u64,
    ) -> Result<PreparedSessionSend, ()> {
        let mut states = Vec::new();
        for hook in self.hooks.iter() {
            let prepared = hook.before_send(command, now_millis).await?;
            command = prepared.command;
            if let Some(state) = prepared.state {
                states.push(state);
            }
        }
        Ok(PreparedSessionSend { command, states })
    }

    pub async fn after_send(
        &self,
        states: Vec<Box<dyn SessionSendHookState>>,
        outcome: &SessionSendOutcome,
    ) -> Result<(), ()> {
        for state in states {
            state.after_send(outcome).await?;
        }
        Ok(())
    }
}
