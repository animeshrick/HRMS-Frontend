// Which conversation the Messages page has open right now (an emp_id), or null. The message alerts read it so that a message
// arriving in the conversation the person is already looking at does not also pop up as a floating card.
let openEmpId: string | null = null;

export function setOpenConversation(empId: string | null): void {
  openEmpId = empId;
}

export function getOpenConversation(): string | null {
  return openEmpId;
}
