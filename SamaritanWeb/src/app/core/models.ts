export const BLOOD_GROUPS = ['Unknown', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'];
export const REQUEST_STATUSES = ['Pending', 'Subleader assigned', 'Dialler assigned', 'No dialler found', 'Donor assigned', 'No donor found', 'Completed', 'Canceled'];
export interface Person { id: number; name: string; phoneNumber: string; }
export interface Patient extends Person {
  nationalId: string; age: number; gender: number; bloodGroup: number;
  medicalCondition: string; quarantineLocation: string; maritalStatus: number;
  patientCompanionName?: string; patientCompanionPhone?: string;
  [key: string]: unknown;
}
export interface Donor extends Person {
  age: number; gender: number; bloodGroup: number; lastDonationDate: string; availability: string;
  [key: string]: unknown;
}
export interface Companion extends Person { degree: number; faculty: number; haveACar: boolean; [key: string]: unknown; }
export interface AssistanceRequest {
  id: number; patientId: number; patientFullName: string; medicalCondition: string;
  requestStatus: number; donationLocation: string; donationDate: string;
  nBloodBagsReq: number; nFreshBloodBagsReq: number; nPlateletsReq: number; nPlasmaReq: number;
  hemoglobinLevel: number; patientCompanionName: string; patientCompanionPhone1: string;
  canAfford: boolean; donorId: number; servantCompanionId: number; timeline: string;
}
export interface CallLog {
  id: number; donorId: number; dateTime: string; callResponse: number;
  willDonate: boolean; note?: string; servantDiallerId: string;
}
export function isOpen(request: AssistanceRequest): boolean { return request.requestStatus < 6; }
export function units(request: AssistanceRequest): number {
  return request.nBloodBagsReq + request.nFreshBloodBagsReq + request.nPlateletsReq + request.nPlasmaReq;
}
