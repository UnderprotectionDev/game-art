/** What this system calls the app that shows a folder. */
export const fileManager = navigator.userAgent.includes("Windows")
  ? "File Explorer"
  : "Finder";
