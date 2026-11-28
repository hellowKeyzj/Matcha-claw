use std::net::SocketAddr;

use futures_util::{SinkExt, stream::SplitSink};
use tokio::{net::TcpStream, time::timeout};
use tokio_tungstenite::{
    WebSocketStream,
    tungstenite::{
        self, Bytes, Message,
        protocol::{
            WebSocketConfig,
            frame::{
                Frame,
                coding::{Data, OpCode},
            },
        },
    },
};

use super::{Delivery, Error, REQUEST_DEADLINE};

pub(super) type Socket = WebSocketStream<TcpStream>;

// Match the native /ws receive limits; these do not change local receive budgets.
const MAX_OUTBOUND_FRAME_BYTES: usize = 16 * 1024 * 1024;
pub(super) const MAX_OUTBOUND_MESSAGE_BYTES: usize = 64 * 1024 * 1024;

pub(super) async fn connect(address: SocketAddr, max_bytes: usize) -> Result<Socket, Error> {
    let stream = timeout(REQUEST_DEADLINE, TcpStream::connect(address))
        .await
        .map_err(|_| Error::local("deadline", Delivery::NotSent))?
        .map_err(|_| Error::local("connect_failed", Delivery::NotSent))?;
    // The management token belongs only in initialize, never the URL or upgrade headers.
    let config = WebSocketConfig::default()
        .max_message_size(Some(max_bytes))
        .max_frame_size(Some(max_bytes));
    let (socket, _) = timeout(
        REQUEST_DEADLINE,
        tokio_tungstenite::client_async_with_config(
            format!("ws://{address}/ws"),
            stream,
            Some(config),
        ),
    )
    .await
    .map_err(|_| Error::local("deadline", Delivery::NotSent))?
    .map_err(|_| Error::local("upgrade_failed", Delivery::NotSent))?;
    Ok(socket)
}

pub(super) async fn send_text(
    writer: &mut SplitSink<Socket, Message>,
    text: String,
) -> tungstenite::Result<()> {
    if text.len() <= MAX_OUTBOUND_FRAME_BYTES {
        return writer.send(Message::Text(text.into())).await;
    }

    // Keep all fragments of one RPC together; tungstenite masks and flushes them.
    let mut payload = Bytes::from(text);
    let mut opcode = Data::Text;
    while !payload.is_empty() {
        let chunk = payload.split_to(payload.len().min(MAX_OUTBOUND_FRAME_BYTES));
        writer
            .feed(Message::Frame(Frame::message(
                chunk,
                OpCode::Data(opcode),
                payload.is_empty(),
            )))
            .await?;
        opcode = Data::Continue;
    }
    writer.flush().await
}
