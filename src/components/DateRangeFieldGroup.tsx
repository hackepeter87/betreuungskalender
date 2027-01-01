import type { InputHTMLAttributes } from "react";
import type { FieldHelpId } from "../config/fieldHelp";
import { FieldHelpButton } from "./FieldHelp";

type DateInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  "data-testid"?: string;
};

export function DateRangeFieldGroup({
  groupLabel,
  fromInput,
  toInput,
  fromLabel,
  toLabel,
  helpId,
  testId
}: {
  groupLabel: string;
  fromInput: DateInputProps;
  toInput: DateInputProps;
  fromLabel: string;
  toLabel: string;
  helpId?: FieldHelpId;
  testId?: string;
}) {
  return (
    <fieldset className="date-time-field-group" data-testid={testId}>
      <legend className="field-label-row">
        <span>{groupLabel}</span>
        {helpId ? <FieldHelpButton fieldId={helpId} /> : null}
      </legend>
      <div className="date-time-field-group__fields">
        <label className="field">
          <span>{fromLabel}</span>
          <input {...fromInput} type="date" />
        </label>
        <label className="field">
          <span>{toLabel}</span>
          <input {...toInput} type="date" />
        </label>
      </div>
    </fieldset>
  );
}
