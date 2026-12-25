import { jobNoticeSchema } from "@gameartcraft/contracts";
import type { JobNotice } from "@gameartcraft/contracts";

interface Notice {
  on: ((event: "click", listener: () => void) => unknown) &
    ((event: "close", listener: () => void) => unknown);
  show: () => void;
}

/** Shows a system notification for a finished job while the user is in another
 * app. In the window itself the job already reports its own result. */
export function createJobNotifier({
  focused,
  create,
  open,
}: {
  focused: () => boolean;
  /** `null` where the system shows no notifications. */
  create: (notice: JobNotice) => Notice | null;
  open: (job: Pick<JobNotice, "projectId" | "jobId">) => void;
}) {
  // A collected notification loses its click, so each one is held until closed.
  const shown = new Map<string, Notice>();
  return (input: unknown) => {
    const notice = jobNoticeSchema.safeParse(input);
    if (!notice.success || focused()) {
      return false;
    }
    const { projectId, jobId } = notice.data;
    const notification = create(notice.data);
    if (notification === null) {
      return false;
    }
    const release = () => {
      if (shown.get(jobId) === notification) {
        shown.delete(jobId);
      }
    };
    notification.on("click", () => {
      release();
      open({ projectId, jobId });
    });
    notification.on("close", release);
    shown.set(jobId, notification);
    notification.show();
    return true;
  };
}
