use std::time::Duration;

use foundation::process::supervision::SupervisorPhase;
use tokio::{sync::watch, time::Instant};
use tokio_util::sync::CancellationToken;

use crate::{
    client::{Client, Error},
    peer::MatchaPeerLifecycleHandle,
};

pub async fn observe_catalog(
    client: Client,
    changed: watch::Sender<()>,
    cancellation: CancellationToken,
    lifecycle: MatchaPeerLifecycleHandle,
) -> Result<(), Error> {
    const INITIAL_DELAY: Duration = Duration::from_secs(1);
    const MAX_DELAY: Duration = Duration::from_secs(30);

    let mut states = lifecycle.subscribe();
    let mut generation = None;
    let mut reconnect_delay = INITIAL_DELAY;
    loop {
        if states.borrow_and_update().phase() == SupervisorPhase::ShutDown
            || cancellation.is_cancelled()
        {
            return Ok(());
        }
        let Some(lease) = lifecycle.lease().filter(|lease| !lease.is_cancelled()) else {
            tokio::select! {
                biased;
                _ = cancellation.cancelled() => return Ok(()),
                result = states.changed() => if result.is_err() { return Ok(()); },
            }
            continue;
        };
        if generation != Some(lease.generation()) {
            generation = Some(lease.generation());
            reconnect_delay = INITIAL_DELAY;
        }

        let result = {
            let attempt = cancellation.child_token();
            let opening = client.subscribe_session_catalog_cancellable(&attempt);
            tokio::pin!(opening);
            // Let the cancelled open settle its socket before retiring this attempt.
            tokio::select! {
                biased;
                _ = lease.cancelled() => {
                    attempt.cancel();
                    opening.await
                }
                result = &mut opening => result,
            }
        };
        let error = match result {
            Ok(mut subscription) => {
                let connected_at = Instant::now();
                let mut saw_invalidation = false;
                let error = loop {
                    tokio::select! {
                        biased;
                        _ = cancellation.cancelled() => break None,
                        _ = lease.cancelled() => break None,
                        result = subscription.recv() => {
                            if cancellation.is_cancelled() || lease.is_cancelled() {
                                break None;
                            }
                            match result {
                                Ok(()) => {
                                    saw_invalidation = true;
                                    changed.send_replace(());
                                }
                                Err(error) => break Some(error),
                            }
                        }
                    }
                };
                if saw_invalidation && connected_at.elapsed() >= MAX_DELAY {
                    reconnect_delay = INITIAL_DELAY;
                }
                let _ = subscription.close().await;
                error
            }
            Err(error) => Some(error),
        };
        if cancellation.is_cancelled() {
            return Ok(());
        }
        if lease.is_cancelled() {
            continue;
        }
        let Some(error) = error else {
            continue;
        };
        let retiring = error.code() == Some(-32003) && error.kind() == "server_shutdown";
        if (!retiring && error.code().is_some())
            || matches!(
                error.kind(),
                "protocol" | "unsupported_protocol" | "client_shutdown"
            )
        {
            return Err(error);
        }
        platform::trace::runtime_trace("matcha.session.catalog.reconnecting", || {
            serde_json::json!({
                "delivery": format!("{:?}", error.delivery()),
                "serverShutdown": retiring,
            })
        });
        tokio::select! {
            biased;
            _ = cancellation.cancelled() => return Ok(()),
            _ = lease.cancelled() => {},
            _ = tokio::time::sleep(reconnect_delay) => {
                reconnect_delay = (reconnect_delay * 2).min(MAX_DELAY);
            },
        }
    }
}
