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
import { Fragment, useState } from "react";

import { fileManager } from "../../../file-manager";

const kinds: Record<DamagedRecord["kind"], string> = {
  source: "Source",
  candidate: "Candidate",
  revision: "Revision",
};

const reasons: Record<DamagedRecord["reason"], string> = {
  missingImage: "Image file is missing",
  imageMismatch: "Image file doesn't match its record",
  invalidRecord: "Record file can't be read",
  brokenLineage: "Built from a damaged record",
  invalidApproval: "Asset history is incomplete",
};

/** Breaks a project path only after its slashes. */
function BreakablePath({ path }: { path: string }) {
  return path.split("/").map((part, index, parts) => (
    // oxlint-disable-next-line react/no-array-index-key -- Path segments can repeat; their order is the identity.
    <Fragment key={index}>
      {part}
      {index < parts.length - 1 && (
        <>
          /<wbr />
        </>
      )}
    </Fragment>
  ));
}

/** Records left out at open. The rest of the Project stays usable. */
export function DamagedRecordsNotice({
  records,
}: {
  records: readonly DamagedRecord[];
}) {
  const [open, setOpen] = useState(false);
  const count = records.length;
  const title = `${count} ${count === 1 ? "record" : "records"} couldn't be read`;
  const groups = Map.groupBy(records, (record) => record.reason);
  const hidden = count === 1 ? "It's" : "They're";
  // A polite live region: the Project opened and stays usable.
  return (
    <output className="block">
      <Alert role="presentation" variant="warning">
        <FileWarningIcon aria-hidden="true" />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          <Collapsible open={open} onOpenChange={setOpen}>
            <div className="library-damaged-summary">
              <p>
                {hidden} hidden and left unchanged in the project folder. Your
                other records open as usual.
              </p>
              <CollapsibleTrigger
                render={<Button variant="secondary" size="sm" />}
              >
                {open ? "Hide files" : "Show files"}
              </CollapsibleTrigger>
            </div>
            <CollapsibleContent>
              {groups.has("missingImage") && (
                <p>
                  Use <strong>Show project in {fileManager}</strong> to locate
                  the project. Restore the missing PNGs from a backup at the
                  paths below, then close and reopen the project. Leave the
                  record files and dependent results in place.
                </p>
              )}
              <ul aria-label="Damaged records" className="library-damaged-list">
                {[...groups].map(([reason, files]) => (
                  <li key={reason}>
                    <p className="library-damaged-reason">
                      {files.length} · {reasons[reason]}
                    </p>
                    <ul aria-label={reasons[reason]}>
                      {files.map((record) => (
                        <li key={record.recordPath}>
                          <span>{kinds[record.kind]} · </span>
                          {record.imagePath !== undefined && (
                            <>
                              <code>
                                <BreakablePath path={record.imagePath} />
                              </code>
                              <span> · Record </span>
                            </>
                          )}
                          <code>
                            <BreakablePath path={record.recordPath} />
                          </code>
                        </li>
                      ))}
                    </ul>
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
