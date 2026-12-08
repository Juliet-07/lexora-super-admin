import { useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const INDUSTRY_OPTIONS = [
  "Financial Services",
  "Legal",
  "Healthcare",
  "Real Estate",
  "Technology",
  "Insurance",
  "Consulting",
  "Agriculture",
];
const OTHER = "Other";

/**
 * Industry dropdown. Choosing "Other" reveals a text box; whatever is typed
 * there is what gets saved as the industry (so the tenant list, details and
 * filters show the real industry, never the word "Other").
 *
 * `value` is always the real industry text; "" means nothing chosen yet.
 */
export default function IndustrySelect({
  value,
  onChange,
  placeholder = "Select industry",
}: {
  value: string;
  onChange: (industry: string) => void;
  placeholder?: string;
}) {
  // A saved industry that isn't one of the presets is shown as "Other"
  // with its text filled in.
  const [other, setOther] = useState(
    !!value && value !== OTHER && !INDUSTRY_OPTIONS.includes(value),
  );
  const selected = other ? OTHER : value;

  return (
    <div className="space-y-2">
      <Select
        value={selected}
        onValueChange={(v) => {
          if (v === OTHER) {
            setOther(true);
            // Start the text box empty so the required check holds until
            // the user types the industry.
            onChange("");
          } else {
            setOther(false);
            onChange(v);
          }
        }}
      >
        <SelectTrigger className="mt-1.5">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {INDUSTRY_OPTIONS.map((i) => (
            <SelectItem key={i} value={i}>
              {i}
            </SelectItem>
          ))}
          <SelectItem value={OTHER}>{OTHER}</SelectItem>
        </SelectContent>
      </Select>
      {other && (
        <Input
          autoFocus
          maxLength={80}
          placeholder="Type the industry, e.g. Mining"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
