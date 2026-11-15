use super::*;

impl OrganizationFacts {
    pub(super) fn validate_activity_continuation(
        &self,
        request: &ActivityRequest,
    ) -> Result<(), OrganizationFactsError> {
        let Some(parent_id) = &request.continuation_of else { return Ok(()); };
        let invalid = OrganizationFactsError::InvalidActivity;
        let parent = self.deliveries.delivery(parent_id).ok_or_else(|| invalid.clone())?;
        let parent_activity = ActivityId::new(parent_id.as_str()).ok()
            .and_then(|id| self.activities.activity(&id)).ok_or_else(|| invalid.clone())?;
        let previous = parent_activity.facts();
        if previous.run_id != request.run_id || previous.node_id != request.node_id
            || previous.fence != request.fence || previous.target != request.target
            || request.max_attempts != 1
            || request.input_artifact_ids != previous.input_artifact_ids
        {
            return Err(invalid);
        }
        let (ActivityKind::AgentTask { task_id, role_id, session_ref, .. },
            ActivityKind::AgentTask { task_id: old_task, role_id: old_role, session_ref: old_session, .. }) =
            (&request.activity_kind, &previous.activity_kind) else { return Err(invalid); };
        if task_id != old_task || role_id != old_role || session_ref != old_session
            || parent.facts().run_id != request.run_id.as_str()
            || parent.facts().node_id != request.node_id.as_str()
            || parent.facts().node_execution_id != request.node_execution_id.as_str()
        {
            return Err(invalid);
        }
        let settled_at = match (parent_activity.phase(), parent.phase()) {
            (ActivityPhase::Completed { completed_at }, DeliveryPhase::TerminalObserved { observation })
                if matches!(observation.resolution(), TerminalObservationResolution::NeedsHuman { resolved_at, .. } if resolved_at == completed_at) => *completed_at,
            (ActivityPhase::Failed { failed_at, .. }, DeliveryPhase::Failed { failed_at: delivered_at, .. })
                if failed_at == delivered_at => *failed_at,
            _ => return Err(invalid),
        };
        if request.created_at < settled_at { return Err(invalid); }
        Ok(())
    }
}
