mod connection;
mod error;
mod http;
mod schedule_receipts;
mod session_catalog;
mod subscription;
mod websocket;

use std::{
    fmt,
    net::SocketAddr,
    sync::{
        Arc, Weak,
        atomic::{AtomicU64, Ordering},
    },
    time::Duration,
};

use serde_json::{Value, json};
use tokio::sync::{Mutex, OnceCell};
use tokio_util::{sync::CancellationToken, task::TaskTracker};

use crate::{lifecycle::secret::Secret, protocol::wire::APP_SERVER_PROTOCOL_VERSION};

use connection::{Connection, Notifications};
pub use error::{Delivery, Error};
pub use schedule_receipts::{ScheduleReceiptChange, ScheduleReceiptSubscription};
pub use session_catalog::SessionCatalogSubscription;
pub use subscription::{Event, Subscription};

pub(crate) const REQUEST_DEADLINE: Duration = Duration::from_secs(30);
const MAX_CONTROL_BYTES: usize = 1024 * 1024;
// Session history and events carry original inline sources, not opaque media refs.
// Cover one 50 MiB source after base64, plus 1 MiB of native/JSON metadata.
const MAX_CONTENT_BYTES: usize = ((50 * 1024 * 1024 + 2) / 3) * 4 + MAX_CONTROL_BYTES;
const MAX_REQUEST_ID: u64 = 9_007_199_254_740_991;
static NEXT_REQUEST_ID: AtomicU64 = AtomicU64::new(1);

#[derive(Clone)]
pub struct Client {
    inner: Arc<Inner>,
}

pub(crate) struct IabConnection {
    connection: Arc<Connection>,
}

// A receipt keeps the original generation identifiable without owning its socket.
pub(crate) struct IabPeer(Weak<Connection>);

impl IabPeer {
    pub(crate) fn pin(&self) -> Option<IabConnection> {
        self.0
            .upgrade()
            .filter(|connection| connection.is_connected())
            .map(|connection| IabConnection { connection })
    }

    pub(crate) fn matches(&self, connection: &IabConnection) -> bool {
        std::ptr::eq(self.0.as_ptr(), Arc::as_ptr(&connection.connection))
    }
}

impl IabConnection {
    pub(crate) fn is_connected(&self) -> bool {
        self.connection.is_connected()
    }

    pub(crate) fn peer(&self) -> IabPeer {
        IabPeer(Arc::downgrade(&self.connection))
    }

    pub(crate) async fn acquire(&self, params: Value) -> Result<Value, Error> {
        self.connection
            .call(
                next_id()?,
                "iab.lease.acquire",
                params,
                &CancellationToken::new(),
            )
            .await
    }

    pub(crate) async fn wait(&self, params: Value) -> Result<Value, Error> {
        self.connection
            .call(
                next_id()?,
                "iab.lease.wait",
                params,
                &CancellationToken::new(),
            )
            .await
    }

    pub(crate) async fn release(&self, params: Value) -> Result<Value, Error> {
        self.connection
            .call(
                next_id()?,
                "iab.lease.release",
                params,
                &CancellationToken::new(),
            )
            .await
    }

    pub(crate) async fn run_wait(&self, params: Value) -> Result<Value, Error> {
        self.connection
            .call(
                next_id()?,
                "iab.run.wait",
                params,
                &CancellationToken::new(),
            )
            .await
    }

    pub(crate) async fn run_release(&self, params: Value) -> Result<Value, Error> {
        self.connection
            .call(
                next_id()?,
                "iab.run.release",
                params,
                &CancellationToken::new(),
            )
            .await
    }
}

struct Inner {
    address: SocketAddr,
    secret: Arc<Secret>,
    control: Mutex<Option<Arc<Connection>>>,
    content: Mutex<Option<Arc<Connection>>>,
    connected: std::sync::Mutex<Option<std::sync::Weak<Connection>>>,
    stopped: CancellationToken,
    // Serializes admission with the first socket failure settled during shutdown.
    admission: std::sync::Mutex<Option<Error>>,
    tasks: TaskTracker,
    shutdown: OnceCell<Result<(), Error>>,
}

impl Client {
    pub fn new(address: SocketAddr, secret: Arc<Secret>) -> Self {
        Self {
            inner: Arc::new(Inner {
                address,
                secret,
                control: Mutex::new(None),
                content: Mutex::new(None),
                connected: std::sync::Mutex::new(None),
                stopped: CancellationToken::new(),
                admission: std::sync::Mutex::new(None),
                tasks: TaskTracker::new(),
                shutdown: OnceCell::new(),
            }),
        }
    }

    pub(crate) fn pin_iab(&self) -> Result<IabConnection, Error> {
        let connection = self
            .inner
            .connected
            .lock()
            .expect("connection observation is not poisoned")
            .as_ref()
            .and_then(std::sync::Weak::upgrade)
            .filter(|connection| !self.inner.stopped.is_cancelled() && connection.is_connected())
            .ok_or_else(|| Error::local("connection_closed", Delivery::NotSent))?;
        Ok(IabConnection { connection })
    }

    pub async fn call(&self, method: &str, params: Value) -> Result<Value, Error> {
        self.call_cancellable(method, params, &CancellationToken::new())
            .await
    }

    pub async fn call_cancellable(
        &self,
        method: &str,
        params: Value,
        cancellation: &CancellationToken,
    ) -> Result<Value, Error> {
        if method.trim().is_empty() || !matches!(params, Value::Object(_) | Value::Array(_)) {
            return Err(Error::local("invalid_params", Delivery::NotSent));
        }
        // Files, directories and Run results can carry full native content.
        if matches!(
            method,
            "agents.files.get"
                | "agents.files.set"
                | "sessions.list"
                | "schedules.list"
                | "schedules.get"
                | "schedules.update"
                | "runs.get"
                | "runs.getByRequest"
                | "runs.list"
                | "runs.submit"
                | "runs.cancel"
                | "runs.releaseInvestigation"
                | "runs.settleInvestigation"
        ) || (method == "sessions.get"
            && params.get("history").and_then(Value::as_bool) == Some(true))
        {
            let mut content = tokio::select! {
                biased;
                _ = cancellation.cancelled() => return Err(Error::local("cancelled", Delivery::NotSent)),
                _ = self.inner.stopped.cancelled() => return Err(Error::local("client_shutdown", Delivery::NotSent)),
                content = self.inner.content.lock() => content,
            };
            self.retire_disconnected(&mut content).await?;
            if content.is_none() {
                *content = Some(self.open_content(Notifications::None, cancellation).await?);
            }
            let connection = content.as_ref().expect("session content connection was opened").clone();
            drop(content);
            return connection.call(next_id()?, method, params, cancellation).await;
        }
        let connection = self.control(cancellation).await?;
        // A call is never reissued, including cancellation, EOF and response loss.
        connection
            .call(next_id()?, method, params, cancellation)
            .await
    }

    pub async fn subscribe(&self, session_id: &str, after_seq: u64) -> Result<Subscription, Error> {
        self.subscribe_cancellable(session_id, after_seq, &CancellationToken::new())
            .await
    }

    pub(crate) async fn subscribe_cancellable(
        &self,
        session_id: &str,
        after_seq: u64,
        cancellation: &CancellationToken,
    ) -> Result<Subscription, Error> {
        subscription::open(self, session_id, after_seq, cancellation).await
    }

    pub async fn subscribe_schedule_receipts(
        &self,
        after_seq: u64,
    ) -> Result<ScheduleReceiptSubscription, Error> {
        self.subscribe_schedule_receipts_cancellable(after_seq, &CancellationToken::new())
            .await
    }

    pub(crate) async fn subscribe_schedule_receipts_cancellable(
        &self,
        after_seq: u64,
        cancellation: &CancellationToken,
    ) -> Result<ScheduleReceiptSubscription, Error> {
        schedule_receipts::open(self, after_seq, cancellation).await
    }

    pub async fn subscribe_session_catalog(&self) -> Result<SessionCatalogSubscription, Error> {
        self.subscribe_session_catalog_cancellable(&CancellationToken::new())
            .await
    }

    pub(crate) async fn subscribe_session_catalog_cancellable(
        &self,
        cancellation: &CancellationToken,
    ) -> Result<SessionCatalogSubscription, Error> {
        session_catalog::open(self, cancellation).await
    }

    pub fn is_connected(&self) -> bool {
        !self.inner.stopped.is_cancelled()
            && self
                .inner
                .connected
                .lock()
                .expect("connection observation is not poisoned")
                .as_ref()
                .and_then(std::sync::Weak::upgrade)
                .is_some_and(|connection| connection.is_connected())
    }

    pub async fn shutdown(&self) -> Result<(), Error> {
        self.inner
            .shutdown
            .get_or_init(|| async {
                {
                    let _admission = self
                        .inner
                        .admission
                        .lock()
                        .expect("connection admission is not poisoned");
                    self.inner.stopped.cancel();
                    self.inner.tasks.close();
                }
                // In-flight opens keep the tracker live until their socket tasks are registered.
                self.inner.tasks.wait().await;
                let mut control = self.inner.control.lock().await;
                let mut content = self.inner.content.lock().await;
                let mut result = Ok(());
                for connection in control.iter().chain(content.iter()) {
                    result = result.and(connection.close().await);
                }
                // A cancelled waiter must leave both receipts reachable until settlement.
                control.take();
                content.take();
                let failure = self
                    .inner
                    .admission
                    .lock()
                    .expect("connection admission is not poisoned")
                    .take();
                result.and(failure.map_or(Ok(()), Err))
            })
            .await
            .clone()
    }

    pub async fn probe_ready(&self, cancellation: &CancellationToken) -> Result<(), Error> {
        let health = self.http_json("/health", cancellation).await?;
        if health.get("ok").and_then(Value::as_bool) != Some(true)
            || health.get("scope").and_then(Value::as_str) != Some("http")
        {
            return Err(Error::local("protocol", Delivery::ResponseReceived));
        }
        let version = self.http_json("/version", cancellation).await?;
        if version.get("protocolVersion").and_then(Value::as_str)
            != Some(APP_SERVER_PROTOCOL_VERSION)
        {
            return Err(Error::local(
                "unsupported_protocol",
                Delivery::ResponseReceived,
            ));
        }
        self.control(cancellation).await?;
        Ok(())
    }

    async fn retire_disconnected(&self, slot: &mut Option<Arc<Connection>>) -> Result<(), Error> {
        if let Some(connection) = slot.as_ref().filter(|connection| !connection.is_connected()) {
            let _ = connection.close().await;
            let _admission = self
                .inner
                .admission
                .lock()
                .expect("connection admission is not poisoned");
            // Once shutdown owns the slot, only it may release the close receipt.
            if self.inner.stopped.is_cancelled() {
                return Err(Error::local("client_shutdown", Delivery::NotSent));
            }
            slot.take();
        }
        Ok(())
    }

    async fn control(&self, cancellation: &CancellationToken) -> Result<Arc<Connection>, Error> {
        let mut control = tokio::select! {
            biased;
            _ = cancellation.cancelled() => return Err(Error::local("cancelled", Delivery::NotSent)),
            _ = self.inner.stopped.cancelled() => return Err(Error::local("client_shutdown", Delivery::NotSent)),
            control = self.inner.control.lock() => control,
        };
        self.retire_disconnected(&mut control).await?;
        if let Some(connection) = control.as_ref() {
            return Ok(connection.clone());
        }
        let connection = self.open(Notifications::None, cancellation).await?;
        *self
            .inner
            .connected
            .lock()
            .expect("connection observation is not poisoned") = Some(Arc::downgrade(&connection));
        *control = Some(connection.clone());
        Ok(connection)
    }

    async fn open(
        &self,
        notifications: Notifications,
        cancellation: &CancellationToken,
    ) -> Result<Arc<Connection>, Error> {
        self.open_bounded(notifications, cancellation, MAX_CONTROL_BYTES)
            .await
    }

    async fn open_content(
        &self,
        notifications: Notifications,
        cancellation: &CancellationToken,
    ) -> Result<Arc<Connection>, Error> {
        self.open_bounded(notifications, cancellation, MAX_CONTENT_BYTES)
            .await
    }

    async fn open_bounded(
        &self,
        notifications: Notifications,
        cancellation: &CancellationToken,
        max_bytes: usize,
    ) -> Result<Arc<Connection>, Error> {
        // The tracker token covers in-flight handshakes as well as the eventual socket task.
        let _opening = self.operation()?;
        let socket = tokio::select! {
            biased;
            _ = cancellation.cancelled() => return Err(Error::local("cancelled", Delivery::NotSent)),
            _ = self.inner.stopped.cancelled() => return Err(Error::local("client_shutdown", Delivery::NotSent)),
            socket = websocket::connect(self.inner.address, max_bytes) => socket?,
        };
        let id = next_id()?;
        let connection = Arc::new(Connection::new(socket, notifications, &self.inner));
        let token = self.inner.secret.issue_bearer_token();
        let initialized = connection
            .call(
                id,
                "initialize",
                json!({
                    "protocolVersion": APP_SERVER_PROTOCOL_VERSION,
                    "token": token.as_str(),
                }),
                cancellation,
            )
            .await;
        drop(token);
        let initialized = match initialized {
            Ok(initialized)
                if initialized.get("protocolVersion").and_then(Value::as_str)
                    == Some(APP_SERVER_PROTOCOL_VERSION) =>
            {
                Ok(())
            }
            Ok(_) => Err(Error::local("unsupported_protocol", Delivery::NotSent)),
            // Initialize cannot have delivered the caller's subsequent business command.
            Err(error) => Err(error.with_delivery(Delivery::NotSent)),
        };
        if let Err(error) = initialized {
            let _ = connection.close().await;
            return Err(error);
        }
        Ok(connection)
    }

    fn operation(&self) -> Result<tokio_util::task::task_tracker::TaskTrackerToken, Error> {
        let _admission = self
            .inner
            .admission
            .lock()
            .expect("connection admission is not poisoned");
        self.validate_endpoint()?;
        Ok(self.inner.tasks.token())
    }

    fn validate_endpoint(&self) -> Result<(), Error> {
        if self.inner.address.port() == 0 || !self.inner.address.ip().is_loopback() {
            return Err(Error::local("invalid_endpoint", Delivery::NotSent));
        }
        if self.inner.stopped.is_cancelled() {
            return Err(Error::local("client_shutdown", Delivery::NotSent));
        }
        Ok(())
    }
}

impl Inner {
    fn record_socket_cleanup_failure(&self, error: &Error) {
        let mut failure = self
            .admission
            .lock()
            .expect("connection admission is not poisoned");
        // A failure settled before shutdown is not retained after socket retirement.
        if self.stopped.is_cancelled() {
            failure.get_or_insert_with(|| error.clone());
        }
    }
}

impl Drop for Inner {
    fn drop(&mut self) {
        self.stopped.cancel();
        self.tasks.close();
    }
}

impl fmt::Debug for Client {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Client")
            .field("connected", &self.is_connected())
            .finish_non_exhaustive()
    }
}

fn next_id() -> Result<u64, Error> {
    NEXT_REQUEST_ID
        .fetch_update(Ordering::Relaxed, Ordering::Relaxed, |id| {
            (id < MAX_REQUEST_ID).then_some(id + 1)
        })
        .map_err(|_| Error::local("request_id_exhausted", Delivery::NotSent))
}
