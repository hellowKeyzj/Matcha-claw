use std::collections::hash_map::Entry;

use serde::{Deserialize, Serialize};

use super::{Acquired, Failure, Leases, RevocationReason, encode, failure, present, uuid};
use crate::client::{IabConnection, IabPeer};

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RunWait {
    #[serde(deserialize_with = "uuid")]
    session_id: String,
    #[serde(deserialize_with = "uuid")]
    instance_id: String,
    #[serde(deserialize_with = "uuid")]
    run_id: String,
    wait: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RunRelease {
    #[serde(deserialize_with = "uuid")]
    session_id: String,
    #[serde(deserialize_with = "uuid")]
    instance_id: String,
    #[serde(deserialize_with = "uuid")]
    run_id: String,
    drained: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RunWaited {
    #[serde(deserialize_with = "uuid")]
    session_id: String,
    #[serde(deserialize_with = "uuid")]
    instance_id: String,
    #[serde(deserialize_with = "uuid")]
    run_id: String,
    state: RunState,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    status: Option<String>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    reason: Option<RevocationReason>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum RunState {
    Current,
    Terminal,
    Revoked,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RunReleased {
    #[serde(deserialize_with = "uuid")]
    session_id: String,
    #[serde(deserialize_with = "uuid")]
    instance_id: String,
    #[serde(deserialize_with = "uuid")]
    run_id: String,
    released: bool,
}

#[derive(Hash, Eq, PartialEq)]
pub(super) struct RunKey {
    session_id: String,
    instance_id: String,
    run_id: String,
}

pub(super) enum Run {
    Bound(IabPeer),
    Released,
}

impl Run {
    fn peer(&self) -> Result<&IabPeer, Failure> {
        match self {
            Self::Bound(peer) => Ok(peer),
            Self::Released => Err(Failure::LeaseRevoked),
        }
    }

    fn pin(&self) -> Result<IabConnection, Failure> {
        self.peer()?.pin().ok_or(Failure::Unavailable)
    }
}

impl Leases {
    pub(super) fn register_run(
        &self,
        acquired: &Acquired,
        connection: &IabConnection,
    ) -> Result<(), Failure> {
        let key = RunKey {
            session_id: acquired.session_id.clone(),
            instance_id: acquired.instance_id.clone(),
            run_id: acquired.run_id.clone(),
        };
        let mut runs = self.runs.lock().expect("IAB run registry is not poisoned");
        match runs.entry(key) {
            Entry::Occupied(entry) => {
                let peer = entry.get().peer()?;
                peer.pin().ok_or(Failure::Unavailable)?;
                if !peer.matches(connection) {
                    return Err(Failure::PeerMismatch);
                }
            }
            Entry::Vacant(entry) => {
                if !connection.is_connected() {
                    return Err(Failure::Unavailable);
                }
                entry.insert(Run::Bound(connection.peer()));
            }
        }
        Ok(())
    }

    pub async fn run_wait(&self, input: RunWait) -> Result<RunWaited, Failure> {
        let key = RunKey {
            session_id: input.session_id.clone(),
            instance_id: input.instance_id.clone(),
            run_id: input.run_id.clone(),
        };
        let connection = {
            let runs = self.runs.lock().expect("IAB run registry is not poisoned");
            runs.get(&key).ok_or(Failure::LeaseUnknown)?.pin()?
        };
        let response = connection
            .run_wait(encode(&input)?)
            .await
            .map_err(failure)?;
        let waited: RunWaited = serde_json::from_value(response).map_err(|_| Failure::Protocol)?;
        if waited.session_id != input.session_id
            || waited.instance_id != input.instance_id
            || waited.run_id != input.run_id
            || !match waited.state {
                RunState::Current => waited.status.is_none() && waited.reason.is_none(),
                RunState::Terminal => waited.reason.is_none(),
                RunState::Revoked => waited.status.is_none() && waited.reason.is_some(),
            }
        {
            return Err(Failure::Protocol);
        }
        // A terminal receipt is a fact about this request's peer, not proof it is still live.
        if matches!(waited.state, RunState::Current) {
            let runs = self.runs.lock().expect("IAB run registry is not poisoned");
            runs.get(&key).ok_or(Failure::LeaseUnknown)?.peer()?;
            if !connection.is_connected() {
                return Err(Failure::Unavailable);
            }
        }
        Ok(waited)
    }

    pub async fn run_release(&self, input: RunRelease) -> Result<RunReleased, Failure> {
        if !input.drained {
            return Err(Failure::InvalidInput);
        }
        let key = RunKey {
            session_id: input.session_id.clone(),
            instance_id: input.instance_id.clone(),
            run_id: input.run_id.clone(),
        };
        let connection = {
            let runs = self.runs.lock().expect("IAB run registry is not poisoned");
            let run = runs.get(&key).ok_or(Failure::LeaseUnknown)?;
            if matches!(run, Run::Released) {
                return Ok(RunReleased {
                    session_id: input.session_id,
                    instance_id: input.instance_id,
                    run_id: input.run_id,
                    released: true,
                });
            }
            run.pin()?
        };
        let response = connection
            .run_release(encode(&input)?)
            .await
            .map_err(failure)?;
        let released: RunReleased =
            serde_json::from_value(response).map_err(|_| Failure::Protocol)?;
        if released.session_id != input.session_id
            || released.instance_id != input.instance_id
            || released.run_id != input.run_id
            || !released.released
        {
            return Err(Failure::Protocol);
        }
        let mut runs = self.runs.lock().expect("IAB run registry is not poisoned");
        let run = runs.get_mut(&key).ok_or(Failure::LeaseUnknown)?;
        // A validated native acknowledgement wins an immediately following socket close.
        *run = Run::Released;
        Ok(released)
    }
}
