//! Streaming Deflate-compressed ZIP container encoding for the diagnostics archive.

use std::io::{self, Cursor, Seek, SeekFrom, Write};

use zip::{CompressionMethod, DateTime, ZipWriter, write::SimpleFileOptions};

use super::{ARCHIVE_BYTE_LIMIT, DiagnosticsArchiveError};

const INITIAL_ARCHIVE_CAPACITY: usize = 256 * 1024;

/// In-memory ZIP sink that enforces `ARCHIVE_BYTE_LIMIT` at every write so the compressed buffer
/// can never grow past the archive budget even transiently.
struct BoundedArchiveBuffer {
    inner: Cursor<Vec<u8>>,
    limit: u64,
}

impl BoundedArchiveBuffer {
    fn new(limit: u64) -> Self {
        Self {
            inner: Cursor::new(Vec::with_capacity(INITIAL_ARCHIVE_CAPACITY)),
            limit,
        }
    }

    fn into_inner(self) -> Vec<u8> {
        self.inner.into_inner()
    }
}

impl Write for BoundedArchiveBuffer {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        let end = self
            .inner
            .position()
            .checked_add(buf.len() as u64)
            .ok_or_else(|| io::Error::other("diagnostics archive bound exceeded"))?;
        if end > self.limit {
            return Err(io::Error::other("diagnostics archive bound exceeded"));
        }
        self.inner.write(buf)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.inner.flush()
    }
}

impl Seek for BoundedArchiveBuffer {
    fn seek(&mut self, pos: SeekFrom) -> io::Result<u64> {
        self.inner.seek(pos)
    }
}

/// Streams collected entries directly into an in-memory Deflate-compressed ZIP image while
/// enforcing the compressed archive byte bound at the writer boundary.
pub(super) struct ArchiveEncoder {
    writer: ZipWriter<BoundedArchiveBuffer>,
    options: SimpleFileOptions,
    entries: usize,
}

impl ArchiveEncoder {
    pub(super) fn new() -> Self {
        let options = SimpleFileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .compression_level(Some(4))
            .last_modified_time(DateTime::default());
        Self {
            writer: ZipWriter::new(BoundedArchiveBuffer::new(ARCHIVE_BYTE_LIMIT)),
            options,
            entries: 0,
        }
    }

    pub(super) fn write_entry(
        &mut self,
        name: &str,
        parts: &[&[u8]],
    ) -> Result<(), DiagnosticsArchiveError> {
        if u16::try_from(self.entries.saturating_add(1)).is_err() {
            return Err(DiagnosticsArchiveError::OutputUnavailable);
        }
        self.writer
            .start_file(name, self.options)
            .map_err(|_| DiagnosticsArchiveError::OutputUnavailable)?;
        for part in parts {
            if !part.is_empty() {
                self.writer
                    .write_all(part)
                    .map_err(|_| DiagnosticsArchiveError::OutputUnavailable)?;
            }
        }
        self.entries += 1;
        Ok(())
    }

    pub(super) fn finish(self) -> Result<(usize, Vec<u8>), DiagnosticsArchiveError> {
        let image = self
            .writer
            .finish()
            .map(BoundedArchiveBuffer::into_inner)
            .map_err(|_| DiagnosticsArchiveError::OutputUnavailable)?;
        if image.len() as u64 > ARCHIVE_BYTE_LIMIT {
            return Err(DiagnosticsArchiveError::OutputUnavailable);
        }
        Ok((self.entries, image))
    }
}

#[cfg(test)]
mod tests {
    use std::io::{Cursor, Read};

    use super::*;

    #[test]
    fn bounded_archive_buffer_rejects_writes_above_limit_without_overshooting() {
        let mut buffer = BoundedArchiveBuffer::new(16);
        assert_eq!(buffer.write(b"0123456789").unwrap(), 10);
        assert_eq!(buffer.write(b"abcdef").unwrap(), 6);

        let err = buffer.write(b"x").unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::Other);
        assert_eq!(buffer.into_inner().len(), 16);
    }

    #[test]
    fn archive_encoder_streams_multipart_slices_into_valid_deflate_zip() {
        let mut encoder = ArchiveEncoder::new();
        encoder
            .write_entry("diagnostics.json", &[b"{\"ok\":true}"])
            .unwrap();
        encoder
            .write_entry("runtime/logs/log-000.txt", &[b"header\n\n", b"", b"body line\n"])
            .unwrap();

        let (count, image) = encoder.finish().unwrap();
        assert_eq!(count, 2);

        let mut reader = ::zip::ZipArchive::new(Cursor::new(image)).unwrap();
        assert_eq!(reader.len(), 2);

        let mut log = reader.by_name("runtime/logs/log-000.txt").unwrap();
        assert_eq!(log.compression(), CompressionMethod::Deflated);
        let mut content = String::new();
        log.read_to_string(&mut content).unwrap();
        assert_eq!(content, "header\n\nbody line\n");
    }

    #[test]
    fn archive_encoder_rejects_compressed_output_above_limit() {
        let mut writer = ZipWriter::new(BoundedArchiveBuffer::new(128));
        let options = SimpleFileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .compression_level(Some(4))
            .last_modified_time(DateTime::default());
        let mut noise = Vec::with_capacity(4096);
        let mut state: u32 = 0x1234_5678;
        for _ in 0..4096 {
            state = state.wrapping_mul(1664525).wrapping_add(1013904223);
            noise.push((state >> 24) as u8);
        }

        let write_result = writer
            .start_file("noise.bin", options)
            .and_then(|()| writer.write_all(&noise).map_err(::zip::result::ZipError::Io))
            .and_then(|()| writer.finish());
        assert!(write_result.is_err());
    }
}

