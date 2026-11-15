use std::{io::Write, ops::Range};

use serde::{de::IgnoredAny, de::DeserializeOwned};
use serde_json::Deserializer;

use super::failure;
use crate::rpc;

pub(super) struct Member {
    pub name: String,
    pub key: Range<usize>,
    pub value: Range<usize>,
}

pub(super) type Change = (Range<usize>, String);

// The caller has already validated the complete JSON with serde. Only locate
// object members; serde skips each value without rebuilding its payload.
pub(super) fn object(input: &[u8], range: Range<usize>) -> rpc::Result<Vec<Member>> {
    let mut position = range.start;
    whitespace(input, &mut position);
    if input.get(position) != Some(&b'{') {
        return Err(failure("native_jsonl_tokens"));
    }
    position += 1;
    whitespace(input, &mut position);
    let mut members = Vec::new();
    while input.get(position) != Some(&b'}') {
        let start = position;
        let name = token::<String>(input, &mut position, range.end)?;
        let key = start..position;
        whitespace(input, &mut position);
        if input.get(position) != Some(&b':') {
            return Err(failure("native_jsonl_tokens"));
        }
        position += 1;
        whitespace(input, &mut position);
        let start = position;
        token::<IgnoredAny>(input, &mut position, range.end)?;
        members.push(Member { name, key, value: start..position });
        whitespace(input, &mut position);
        match input.get(position) {
            Some(b',') => {
                position += 1;
                whitespace(input, &mut position);
            }
            Some(b'}') => break,
            _ => return Err(failure("native_jsonl_tokens")),
        }
    }
    Ok(members)
}

pub(super) fn field<'a>(members: &'a [Member], name: &str) -> rpc::Result<Option<&'a Member>> {
    let mut matches = members.iter().filter(|member| member.name == name);
    let found = matches.next();
    if matches.next().is_some() {
        return Err(failure("native_jsonl_duplicate_path"));
    }
    Ok(found)
}

pub(super) fn write(
    input: &[u8],
    mut changes: Vec<Change>,
    output: &mut impl Write,
) -> rpc::Result<()> {
    changes.sort_unstable_by_key(|(range, _)| range.start);
    let mut position = 0;
    for (range, value) in changes {
        if range.start < position || range.end > input.len() {
            return Err(failure("native_jsonl_tokens"));
        }
        output.write_all(&input[position..range.start])
            .map_err(|_| failure("native_jsonl_write"))?;
        serde_json::to_writer(&mut *output, &value)
            .map_err(|_| failure("native_jsonl_encode"))?;
        position = range.end;
    }
    output.write_all(&input[position..]).map_err(|_| failure("native_jsonl_write"))
}

fn token<T: DeserializeOwned>(input: &[u8], position: &mut usize, end: usize) -> rpc::Result<T> {
    let mut stream = Deserializer::from_slice(&input[*position..end]).into_iter::<T>();
    let value = stream.next().ok_or_else(|| failure("native_jsonl_tokens"))?
        .map_err(|_| failure("native_jsonl_tokens"))?;
    *position += stream.byte_offset();
    Ok(value)
}

fn whitespace(input: &[u8], position: &mut usize) {
    while input.get(*position).is_some_and(u8::is_ascii_whitespace) {
        *position += 1;
    }
}
