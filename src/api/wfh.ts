// Work from home is not leave: it has its own requests and its own endpoints (/wfh/...). There is no balance to read.
import { apiRequest } from "./client";
import type { MessageResponse, WfhApplyRequest, WfhApproval, WfhRequestRow } from "./types";

export const applyWfh = (token: string, request: WfhApplyRequest) =>
  apiRequest<{ wfh_id: number; status: string; approver: string; message: string }>("/wfh/apply", { method: "POST", body: request, token });

export const getMyWfh = (token: string) => apiRequest<WfhRequestRow[]>("/wfh/mine", { token });

export const cancelWfh = (token: string, wfhId: number) => apiRequest<MessageResponse>(`/wfh/${wfhId}/cancel`, { method: "POST", token });

/** Requests waiting for a decision. Only the super admin decides them; everybody else gets an empty list. */
export const getWfhApprovals = (token: string) => apiRequest<WfhApproval[]>("/wfh/approvals", { token });

export const decideWfh = (token: string, wfhId: number, decision: "approved" | "rejected", note?: string) =>
  apiRequest<{ wfh_id: number; status: string }>(`/wfh/${wfhId}/decision`, { method: "POST", body: { decision, note }, token });
