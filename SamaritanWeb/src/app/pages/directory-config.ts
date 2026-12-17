import { BLOOD_GROUPS } from '../core/models';

export interface FieldOption {
  value: number;
  labelKey?: string;
  label?: string;
}

export interface Field {
  key: string;
  labelKey: string;
  type?: 'text' | 'tel' | 'number' | 'date' | 'select' | 'checkbox' | 'textarea';
  required?: boolean;
  min?: number;
  max?: number;
  pattern?: string;
  hintKey?: string;
  options?: FieldOption[];
  initial?: string | number | boolean;
}

export interface DirectoryConfig {
  titleKey: string;
  singularKey: string;
  singularCapKey: string;
  descriptionKey: string;
  endpoint: string;
  icon: string;
  fields: Field[];
}

const keyedChoices = (prefix: string, count: number): FieldOption[] =>
  Array.from({ length: count }, (_, value) => ({ value, labelKey: `${prefix}.${value}` }));

const name: Field = { key: 'name', labelKey: 'field.name', required: true };
const phone: Field = { key: 'phoneNumber', labelKey: 'field.phoneNumber', type: 'tel', required: true, pattern: '[0-9]{11}', hintKey: 'field.phoneHint' };
const gender: Field = { key: 'gender', labelKey: 'field.gender', type: 'select', options: keyedChoices('opt.gender', 2), initial: 0 };
const blood: Field = {
  key: 'bloodGroup',
  labelKey: 'field.bloodGroup',
  type: 'select',
  required: true,
  options: BLOOD_GROUPS.slice(1).map((label, i) => ({ value: i + 1, label })),
};

export const DIRECTORY_CONFIG: Record<string, DirectoryConfig> = {
  patients: {
    titleKey: 'dir.patients.title',
    singularKey: 'dir.patients.singular',
    singularCapKey: 'dir.patients.singularCap',
    descriptionKey: 'dir.patients.description',
    endpoint: 'Patient',
    icon: 'people',
    fields: [
      name,
      phone,
      { key: 'nationalId', labelKey: 'field.nationalId', required: true, pattern: '[0-9]{14}', hintKey: 'field.nationalIdHint' },
      { key: 'age', labelKey: 'field.age', type: 'number', required: true, min: 0, max: 120 },
      gender,
      blood,
      { key: 'medicalCondition', labelKey: 'field.medicalCondition', type: 'textarea', required: true },
      { key: 'quarantineLocation', labelKey: 'field.quarantineLocation', required: true },
      { key: 'maritalStatus', labelKey: 'field.maritalStatus', type: 'select', options: keyedChoices('opt.marital', 3), initial: 1 },
      { key: 'job', labelKey: 'field.job' },
      { key: 'patientCompanionName', labelKey: 'field.patientCompanionName' },
      { key: 'patientCompanionPhone', labelKey: 'field.patientCompanionPhone', type: 'tel', pattern: '[0-9]{11}', hintKey: 'field.patientCompanionPhoneHint' },
    ],
  },
  donors: {
    titleKey: 'dir.donors.title',
    singularKey: 'dir.donors.singular',
    singularCapKey: 'dir.donors.singularCap',
    descriptionKey: 'dir.donors.description',
    endpoint: 'Donor',
    icon: 'drop',
    fields: [
      name,
      phone,
      { key: 'age', labelKey: 'field.age', type: 'number', required: true, min: 18, max: 80 },
      gender,
      blood,
      { key: 'lastDonationDate', labelKey: 'field.lastDonationDate', type: 'date', hintKey: 'field.lastDonationDateHint' },
      { key: 'availability', labelKey: 'field.availability', type: 'date', required: true },
    ],
  },
  companions: {
    titleKey: 'dir.companions.title',
    singularKey: 'dir.companions.singular',
    singularCapKey: 'dir.companions.singularCap',
    descriptionKey: 'dir.companions.description',
    endpoint: 'ServantCompanion',
    icon: 'heart',
    fields: [
      name,
      phone,
      { key: 'degree', labelKey: 'field.degree', type: 'select', options: keyedChoices('opt.degree', 2), initial: 0 },
      { key: 'faculty', labelKey: 'field.faculty', type: 'select', options: keyedChoices('opt.faculty', 5), initial: 0 },
      { key: 'haveACar', labelKey: 'field.haveACar', type: 'checkbox', initial: false },
    ],
  },
};
