pub struct PreparedNodeContinuation {
    pub claim: crate::ActivityClaim,
    pub request: crate::ActivityExecutionRequest,
    pub workspace: Option<crate::RunWorkspace>,
}
