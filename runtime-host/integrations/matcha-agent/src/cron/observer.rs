use std::time::Duration;

use foundation::process::supervision::SupervisorPhase;
use tokio::{sync::watch, time::Instant};
use tokio_util::sync::CancellationToken;

use crate::{
    client::{Client, Error},
    peer::MatchaPeerLifecycleHandle,
};

/// The existing Cron module scope owns this observer; it never submits or cancels a Run.
pub async fn observe_receipts(
    client: Client,
    changed: watch::Sender<()>,
    cancellation: CancellationToken,
    lifecycle: MatchaPeerLifecycleHandle,
) -> Result<(), Error> {
    const INITIAL_DELAY: Duration = Duration::from_secs(1);
    const MAX_DELAY: Duration = Duration::from_secs(30);

    let mut states = lifecycle.subscribe();
    let mut generation = None;
    let mut cursor = 0;
    let mut resynced = false;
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
        // The lease identifies a ready generation, not the underlying durable store.
        if generation != Some(lease.generation()) {
            if cancellation.is_cancelled() || lease.is_cancelled() {
                continue;
            }
            generation = Some(lease.generation());
            cursor = 0;
            resynced = false;
            reconnect_delay = INITIAL_DELAY;
            changed.send_replace(());
        }
        let result = {
            let attempt = cancellation.child_token();
            let opening = client.subscribe_schedule_receipts_cancellable(cursor, &attempt);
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
                if cancellation.is_cancelled() || lease.is_cancelled() {
                    let _ = subscription.close().await;
                    continue;
                }
                let connected_at = Instant::now();
                changed.send_replace(());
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
                                Ok(change) => {
                                    changed.send_replace(());
                                    cursor = change.seq;
                                }
                                Err(error) => break Some(error),
                            }
                        }
                    }
                };
                if connected_at.elapsed() >= MAX_DELAY {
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
        match (error.code(), error.kind()) {
            (Some(-32002), "schedule_cursor_ahead") | (None, "schedules_sequence_gap") => {
                changed.send_replace(());
                if cursor == 0 || resynced {
                    return Err(error);
                }
                cursor = 0;
                resynced = true;
                continue;
            }
            (Some(-32005), "schedule_sequence_gap") => {
                // Replaying from zero cannot repair a gap in the durable log.
                changed.send_replace(());
                return Err(error);
            }
            (Some(-32003), "server_shutdown")
            | (
                None,
                "connect_failed" | "upgrade_failed" | "connection_closed" | "transport"
                | "deadline",
            ) => {}
            _ => return Err(error),
        }
        platform::trace::runtime_trace("matcha.cron.observer.reconnecting", || {
            serde_json::json!({
                "cursor": cursor,
                "delivery": format!("{:?}", error.delivery()),
                "delaySeconds": reconnect_delay.as_secs(),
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
