import type { DamagedRecord } from "@gameartcraft/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@gameartcraft/ui/components/alert";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@gameartcraft/ui/components/collapsible";
import { FileWarningIcon } from "lucide-react";
import { useState } from "react";

const reasons: Record<DamagedRecord["reason"], string> = {
  missingImage: "Image file is missing",
  imageMismatch: "Image file doesn't match its record",
  invalidRecord: "Record file can't be read",
  brokenLineage: "Built from a damaged record",
  invalidApproval: "Asset history is incomplete",
};

/** Records left out at open. The rest of the Project stays usable. */
export function DamagedRecordsNotice({
  records,
}: {
  records: readonly DamagedRecord[];
}) {
  const [open, setOpen] = useState(false);
  const count = records.length;
  const title = `${count} ${count === 1 ? "record" : "records"} couldn't be read`;
  const hidden = count === 1 ? "It's" : "They're";
  // A polite live region: the Project opened and stays usable.
  return (
    <output className="block">
      <Alert role="presentation" variant="warning">
        <FileWarningIcon aria-hidden="true" />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          <p>
            {hidden} hidden and left unchanged in the project folder. Everything
            else works.
          </p>
          <Collapsible open={open} onOpenChange={setOpen}>
            <CollapsibleTrigger
              render={<Button variant="secondary" size="sm" />}
            >
              {open ? "Hide files" : "Show files"}
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul aria-label="Damaged records" className="library-damaged-list">
                {records.map((record) => (
                  <li key={record.recordPath}>
                    <code title={record.recordPath}>{record.recordPath}</code>
                    <span>{reasons[record.reason]}</span>
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        </AlertDescription>
      </Alert>
    </output>
  );
}
