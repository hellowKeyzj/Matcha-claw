//! Stable filesystem object identity across platforms.
//!
//! Uses `(device, inode)` on Unix and `(volume, file_id)` on Windows so identity verification stays
//! stable while active logs are appended to, yet rejects paths swapped to a different object.

use std::{fs::File, io, path::Path};

#[cfg(unix)]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) struct FileIdentity {
    device: u64,
    inode: u64,
}

#[cfg(unix)]
impl FileIdentity {
    pub(super) fn from_directory_path(path: &Path) -> io::Result<Self> {
        let metadata = std::fs::metadata(path)?;
        Ok(Self::from_metadata(&metadata))
    }

    pub(super) fn from_file_path(path: &Path) -> io::Result<Self> {
        let metadata = std::fs::metadata(path)?;
        Ok(Self::from_metadata(&metadata))
    }

    pub(super) fn from_file(file: &File) -> io::Result<Self> {
        let metadata = file.metadata()?;
        Ok(Self::from_metadata(&metadata))
    }

    pub(super) fn matches_file(self, file: &File) -> bool {
        Self::from_file(file).is_ok_and(|identity| identity == self)
    }

    fn from_metadata(metadata: &std::fs::Metadata) -> Self {
        use std::os::unix::fs::MetadataExt;

        Self {
            device: metadata.dev(),
            inode: metadata.ino(),
        }
    }
}

#[cfg(windows)]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) struct FileIdentity {
    volume: u64,
    file: [u8; 16],
}

#[cfg(windows)]
impl FileIdentity {
    pub(super) fn from_directory_path(path: &Path) -> io::Result<Self> {
        use std::{fs::OpenOptions, os::windows::fs::OpenOptionsExt};
        use windows_sys::Win32::Storage::FileSystem::{
            FILE_FLAG_BACKUP_SEMANTICS, FILE_FLAG_OPEN_REPARSE_POINT, FILE_SHARE_READ,
            FILE_SHARE_WRITE,
        };

        let file = OpenOptions::new()
            .read(true)
            .share_mode(FILE_SHARE_READ | FILE_SHARE_WRITE)
            .custom_flags(FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT)
            .open(path)?;
        Self::from_file(&file)
    }

    pub(super) fn from_file_path(path: &Path) -> io::Result<Self> {
        use std::{fs::OpenOptions, os::windows::fs::OpenOptionsExt};
        use windows_sys::Win32::Storage::FileSystem::{
            FILE_FLAG_OPEN_REPARSE_POINT, FILE_READ_ATTRIBUTES, FILE_SHARE_DELETE,
            FILE_SHARE_READ, FILE_SHARE_WRITE,
        };

        let file = OpenOptions::new()
            .access_mode(FILE_READ_ATTRIBUTES)
            .share_mode(FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE)
            .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT)
            .open(path)?;
        Self::from_file(&file)
    }

    pub(super) fn from_file(file: &File) -> io::Result<Self> {
        use std::{mem::size_of, os::windows::io::AsRawHandle};
        use windows_sys::Win32::{Foundation as F, Storage::FileSystem as FS};

        let mut identity = FS::FILE_ID_INFO::default();
        if unsafe {
            FS::GetFileInformationByHandleEx(
                file.as_raw_handle() as F::HANDLE,
                FS::FileIdInfo,
                (&mut identity as *mut FS::FILE_ID_INFO).cast(),
                size_of::<FS::FILE_ID_INFO>() as u32,
            )
        } == 0
        {
            return Err(io::Error::last_os_error());
        }
        Ok(Self {
            volume: identity.VolumeSerialNumber,
            file: identity.FileId.Identifier,
        })
    }

    pub(super) fn matches_file(self, file: &File) -> bool {
        Self::from_file(file).is_ok_and(|identity| identity == self)
    }
}

#[cfg(not(any(unix, windows)))]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) struct FileIdentity;

#[cfg(not(any(unix, windows)))]
impl FileIdentity {
    pub(super) fn from_directory_path(_path: &Path) -> io::Result<Self> {
        Ok(Self)
    }

    pub(super) fn from_file_path(_path: &Path) -> io::Result<Self> {
        Ok(Self)
    }

    pub(super) fn matches_file(self, _file: &File) -> bool {
        true
    }
}
