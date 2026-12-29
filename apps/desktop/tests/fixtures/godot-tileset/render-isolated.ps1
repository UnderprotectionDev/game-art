$ErrorActionPreference = "Stop"

Add-Type -TypeDefinition @"
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;

public static class ProofDesktop {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct StartupInfo {
        public int Size;
        public string Reserved, Desktop, Title;
        public int X, Y, Width, Height, Columns, Rows, Fill, Flags;
        public short ShowWindow, ReservedSize;
        public IntPtr ReservedBytes, StdIn, StdOut, StdErr;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ProcessInfo {
        public IntPtr Process, Thread;
        public int ProcessId, ThreadId;
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateDesktop(string name, IntPtr device, IntPtr devmode,
        int flags, uint access, IntPtr security);

    [DllImport("user32.dll")]
    private static extern bool CloseDesktop(IntPtr desktop);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CreateProcess(string app, StringBuilder command,
        IntPtr processAttributes, IntPtr threadAttributes, bool inheritHandles,
        int flags, IntPtr environment, string directory, ref StartupInfo startup, out ProcessInfo process);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetExitCodeProcess(IntPtr process, out int exitCode);

    [DllImport("kernel32.dll")]
    private static extern bool TerminateProcess(IntPtr process, int exitCode);

    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);

    public static int Run(string executable, string arguments) {
        var name = "GameArtCraftProof-" + Guid.NewGuid().ToString("N");
        var desktop = CreateDesktop(name, IntPtr.Zero, IntPtr.Zero, 0, 0x1ff, IntPtr.Zero);
        if (desktop == IntPtr.Zero)
            throw new Win32Exception();

        try {
            var startup = new StartupInfo { Size = Marshal.SizeOf(typeof(StartupInfo)), Desktop = name };
            var command = new StringBuilder("\"" + executable + "\" " + arguments);
            ProcessInfo child;
            if (!CreateProcess(executable, command, IntPtr.Zero, IntPtr.Zero, false,
                    0x08000000, IntPtr.Zero, null, ref startup, out child))
                throw new Win32Exception();

            try {
                if (WaitForSingleObject(child.Process, 60000) != 0) {
                    TerminateProcess(child.Process, 1);
                    WaitForSingleObject(child.Process, 5000);
                    throw new TimeoutException("Godot did not complete the isolated render.");
                }
                int exitCode;
                if (!GetExitCodeProcess(child.Process, out exitCode))
                    throw new Win32Exception();
                return exitCode;
            } finally {
                CloseHandle(child.Thread);
                CloseHandle(child.Process);
            }
        } finally {
            CloseDesktop(desktop);
        }
    }
}
"@

$parts = ConvertFrom-Json -InputObject $env:GAC_TILESET_RENDER_ARGS
$quoted = foreach ($part in $parts) {
    '"' + ($part -replace '(\\+)$', '$1$1') + '"'
}
exit [ProofDesktop]::Run($env:GAC_TILESET_RENDER_EXE, ($quoted -join ' '))
