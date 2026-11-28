use std::{
    fs::File,
    io::{self, Read as _},
    path::Path,
};

use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use ed25519_dalek::SigningKey;
use platform::{
    capability::CapabilityDecisionVerifier,
    state_dir::{CanonicalStateDir, StateDirError, StateDirHandle, StateFileReplaceError},
};
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use zeroize::Zeroizing;

const DIRECTORY: &str = "mcp-private";
const RECORD: &str = "mcp.json";
const MAX_RECORD_BYTES: usize = 4096;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Metadata {
    port: u16,
    #[serde(deserialize_with = "deserialize_key", serialize_with = "serialize_key")]
    signing_key: Zeroizing<String>,
}

pub(crate) struct Discovery {
    directory: StateDirHandle,
    _writer_lock: File,
    metadata: Zeroizing<Vec<u8>>,
    verifier: CapabilityDecisionVerifier,
    needs_retirement: bool,
}

impl Discovery {
    pub(crate) fn prepare(state_dir: &Path, port: u16) -> Result<Self, ()> {
        if !state_dir.is_absolute() || port == 0 {
            return Err(());
        }
        let directory = CanonicalStateDir::provision_private(state_dir.join(DIRECTORY))
            .and_then(|directory| directory.open())
            .map_err(|_| ())?;
        // Hold publication custody until shutdown and retirement finish.
        let writer_lock = directory.lock_regular_file("mcp.lock").map_err(|_| ())?;
        let mut secret = Zeroizing::new([0_u8; 32]);
        getrandom::fill(secret.as_mut()).map_err(|_| ())?;
        let signing_key = SigningKey::from_bytes(&secret);
        let mut public_key = vec![
            0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00,
        ];
        public_key.extend_from_slice(signing_key.verifying_key().as_bytes());
        let verifier = CapabilityDecisionVerifier::try_new(&URL_SAFE_NO_PAD.encode(public_key))
            .map_err(|_| ())?;
        let metadata = Metadata {
            port,
            signing_key: Zeroizing::new(URL_SAFE_NO_PAD.encode(secret.as_ref())),
        };
        let mut bytes = Zeroizing::new(Vec::with_capacity(128));
        serde_json::to_writer(&mut *bytes, &metadata).map_err(|_| ())?;
        Ok(Self {
            directory,
            _writer_lock: writer_lock,
            metadata: bytes,
            verifier,
            needs_retirement: false,
        })
    }

    pub(crate) fn descriptor(
        &self,
        org: organization::OrganizationHandle,
        resolver: std::sync::Arc<dyn organization::RoleSessionIdentityResolver>,
        wiki: wiki::WikiHandle,
        maintenance: maintenance::Maintenance,
    ) -> platform::loopback::ModuleDescriptor {
        super::route::descriptor(org, self.verifier.clone(), resolver, wiki, maintenance)
    }

    pub(crate) fn publish(&mut self) -> Result<(), StateFileReplaceError> {
        let result = self.directory.replace_regular_file_bounded_detailed(
            RECORD,
            &self.metadata,
            MAX_RECORD_BYTES,
        );
        self.needs_retirement = match &result {
            Ok(()) => true,
            Err(error) => error.commit_unknown(),
        };
        result
    }

    pub(crate) fn retire(&mut self) -> Result<(), StateDirError> {
        if self.needs_retirement {
            let mut current = Zeroizing::new([0_u8; MAX_RECORD_BYTES + 1]);
            if let Some(length) = read_record(&self.directory, &mut current)?
                && &current[..length] == self.metadata.as_slice()
            {
                self.directory.remove_file(RECORD)?;
            }
            self.needs_retirement = false;
        }
        Ok(())
    }
}

impl Drop for Discovery {
    fn drop(&mut self) {
        let _ = self.retire();
    }
}

pub(super) fn read_signer(state_dir: &Path) -> Result<(u16, SigningKey), ()> {
    let directory = CanonicalStateDir::open_existing(state_dir.join(DIRECTORY))
        .and_then(|directory| directory.open())
        .map_err(|_| ())?;
    let mut bytes = Zeroizing::new([0_u8; MAX_RECORD_BYTES + 1]);
    let length = read_record(&directory, &mut bytes)
        .map_err(|_| ())?
        .ok_or(())?;
    let metadata: Metadata = serde_json::from_slice(&bytes[..length]).map_err(|_| ())?;
    let mut key = Zeroizing::new([0_u8; 32]);
    if metadata.port == 0
        || URL_SAFE_NO_PAD
            .decode_slice(metadata.signing_key.as_bytes(), key.as_mut())
            .map_err(|_| ())?
            != key.len()
    {
        return Err(());
    }
    Ok((metadata.port, SigningKey::from_bytes(&key)))
}

fn read_record(
    directory: &StateDirHandle,
    bytes: &mut [u8; MAX_RECORD_BYTES + 1],
) -> Result<Option<usize>, StateDirError> {
    let Some(mut file) = directory.open_regular_file_readonly(RECORD)? else {
        return Ok(None);
    };
    let mut length = 0;
    while length < bytes.len() {
        match file.read(&mut bytes[length..]) {
            Ok(0) => return Ok(Some(length)),
            Ok(read) => length += read,
            Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
            Err(_) => return Err(StateDirError),
        }
    }
    Err(StateDirError)
}

fn deserialize_key<'de, D: Deserializer<'de>>(decoder: D) -> Result<Zeroizing<String>, D::Error> {
    String::deserialize(decoder).map(Zeroizing::new)
}

fn serialize_key<S: Serializer>(value: &Zeroizing<String>, encoder: S) -> Result<S::Ok, S::Error> {
    encoder.serialize_str(value)
}
