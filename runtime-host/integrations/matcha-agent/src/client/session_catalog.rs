use std::{fmt, sync::Arc};

use serde_json::{Value, json};
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

use crate::protocol::wire::JsonRpcNotification;

use super::{
    Client, Delivery, Error,
    connection::{Connection, Notifications},
    next_id,
};

pub struct SessionCatalogSubscription {
    _client: Client,
    connection: Arc<Connection>,
    notifications: mpsc::Receiver<()>,
}

pub(super) async fn open(
    client: &Client,
    cancellation: &CancellationToken,
) -> Result<SessionCatalogSubscription, Error> {
    let id = next_id()?;
    let (output, notifications) = mpsc::channel(1);
    let connection = client
        .open(Notifications::Catalog(output), cancellation)
        .await?;
    let subscription = SessionCatalogSubscription {
        _client: client.clone(),
        connection,
        notifications,
    };
    let result = subscription
        .connection
        .call(id, "sessions.subscribeCatalog", json!({}), cancellation)
        .await;
    match result {
        Ok(result) if result == json!({"delivery": "live_invalidation"}) => Ok(subscription),
        result => {
            let error = result
                .err()
                .unwrap_or_else(|| Error::local("protocol", Delivery::ResponseReceived));
            let _ = subscription.connection.close().await;
            Err(error)
        }
    }
}

pub(super) fn deliver_invalidation(
    output: &mpsc::Sender<()>,
    notification: JsonRpcNotification,
) -> Result<(), Error> {
    if notification.method != "sessions.catalogChanged"
        || !notification
            .params
            .as_ref()
            .and_then(Value::as_object)
            .is_some_and(|params| params.is_empty())
    {
        return Err(Error::local("protocol", Delivery::ResponseReceived));
    }
    // One pending invalidation already requires a fresh directory read.
    match output.try_send(()) {
        Ok(()) | Err(mpsc::error::TrySendError::Full(())) => Ok(()),
        Err(mpsc::error::TrySendError::Closed(())) => {
            Err(Error::local("connection_closed", Delivery::Unknown))
        }
    }
}

impl SessionCatalogSubscription {
    pub async fn recv(&mut self) -> Result<(), Error> {
        self.notifications
            .recv()
            .await
            .ok_or_else(|| self.connection.failure())
    }

    pub async fn close(self) -> Result<(), Error> {
        self.connection.close().await
    }
}

impl Drop for SessionCatalogSubscription {
    fn drop(&mut self) {
        self.connection.stop();
    }
}

impl fmt::Debug for SessionCatalogSubscription {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("SessionCatalogSubscription")
            .field("connected", &self.connection.is_connected())
            .finish_non_exhaustive()
    }
}
