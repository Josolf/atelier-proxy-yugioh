using System;
using System.IO;
using System.Net;
using System.Diagnostics;
using System.Text;
using System.Threading;
using System.Windows.Forms;

internal static class Launcher {
    enum Probe { Ours, OursStale, Free, Other }
    const int FirstPort = 3000, LastPort = 3009;
    static string Root = AppDomain.CurrentDomain.BaseDirectory;
    static bool Diagnostic = false;
    static void Log(string message) {
        if (!Diagnostic) return;
        Directory.CreateDirectory(Path.Combine(Root, ".cache"));
        File.AppendAllText(Path.Combine(Root, ".cache", "launcher-diagnostic.log"), DateTime.Now.ToString("s") + " " + message + Environment.NewLine);
    }
    // Probe the actual IPv4 listener directly. On some Windows installations
    // localhost first tries IPv6 and exceeds the launcher's short timeout.
    static string Base(int port) { return "http://127.0.0.1:" + port; }
    static string FindNode() {
        string bundled = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), @".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe");
        string portable = Path.Combine(Root, @"runtime\node.exe");
        if (File.Exists(portable)) return portable;
        foreach (string dir in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';')) {
            try { string candidate = Path.Combine(dir.Trim('"'), "node.exe"); if (File.Exists(candidate)) return candidate; } catch { }
        }
        if (File.Exists(bundled)) return bundled;
        throw new Exception("Node.js est introuvable. Installez Node.js 24 puis relancez Atelier Proxy.");
    }
    static string FindBrowser() {
        string[] candidates = {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe")
        };
        foreach (string candidate in candidates) if (File.Exists(candidate)) return candidate;
        throw new Exception("Installez Chrome ou Edge pour ouvrir l'application et ses parametres d'impression.");
    }
    static Probe Check(int port) {
        try {
            var request = (HttpWebRequest)WebRequest.Create(Base(port) + "/api/health");
            request.Timeout = 3000;
            request.ReadWriteTimeout = 3000;
            request.Proxy = null;
            using (var response = request.GetResponse())
            using (var reader = new StreamReader(response.GetResponseStream())) {
                string text = reader.ReadToEnd();
                if (!text.Contains("\"app\":\"atelier-proxy\"") || !text.Contains("\"version\":2")) return Probe.Other;
                // Servers older than the build fingerprint are always replaced.
                if (!text.Contains("\"build\":") || text.Contains("\"stale\":true")) return Probe.OursStale;
                return Probe.Ours;
            }
        } catch (WebException e) {
            return e.Status == WebExceptionStatus.ConnectFailure ? Probe.Free : Probe.Other;
        }
    }
    static void Stop(int port) {
        try {
            var request = (HttpWebRequest)WebRequest.Create(Base(port) + "/api/shutdown");
            request.Method = "POST";
            request.ContentType = "application/json";
            request.Timeout = 3000;
            request.Proxy = null;
            byte[] body = Encoding.UTF8.GetBytes("{}");
            using (var stream = request.GetRequestStream()) stream.Write(body, 0, body.Length);
            using (request.GetResponse()) { }
        } catch (WebException) {
            // Versions without /api/shutdown: the user must stop them (see the error below).
        }
        for (int i = 0; i < 40; i++) {
            if (Check(port) == Probe.Free) return;
            if (i == 8) StopOwnServer(port);
            Thread.Sleep(250);
        }
        throw new Exception("Une ancienne version d'Atelier Proxy tourne encore sur le port " + port + ". Redemarrez Windows, puis relancez Atelier Proxy. Vos decks sont conserves.");
    }
    // Versions older than /api/shutdown ignore the request: stop the listening
    // process only if it is node.exe running this folder's server\index.mjs.
    static void StopOwnServer(int port) {
        try {
            var netstat = new ProcessStartInfo("netstat.exe", "-ano -p TCP");
            netstat.UseShellExecute = false;
            netstat.RedirectStandardOutput = true;
            netstat.CreateNoWindow = true;
            string output;
            using (var p = Process.Start(netstat)) { output = p.StandardOutput.ReadToEnd(); p.WaitForExit(); }
            string server = Path.Combine(Root, "server", "index.mjs");
            foreach (string line in output.Split('\n')) {
                string[] parts = line.Split(new[] { ' ', '\t', '\r' }, StringSplitOptions.RemoveEmptyEntries);
                int pid;
                if (parts.Length < 5 || parts[3] != "LISTENING" || !parts[1].EndsWith(":" + port) || !int.TryParse(parts[4], out pid)) continue;
                using (var search = new System.Management.ManagementObjectSearcher("SELECT Name, CommandLine FROM Win32_Process WHERE ProcessId=" + pid))
                    foreach (System.Management.ManagementObject process in search.Get()) {
                        string name = Convert.ToString(process["Name"]), command = Convert.ToString(process["CommandLine"]);
                        if (name.Equals("node.exe", StringComparison.OrdinalIgnoreCase) && command.IndexOf(server, StringComparison.OrdinalIgnoreCase) >= 0) {
                            Log("Stopping outdated server PID=" + pid);
                            Process.GetProcessById(pid).Kill();
                        }
                    }
            }
        } catch (Exception e) { Log("Outdated server not stopped: " + e.Message); }
    }
    static void Start(string node, int port) {
        var start = new ProcessStartInfo(node, "\"" + Path.Combine(Root, "server", "index.mjs") + "\" --production");
        start.WorkingDirectory = Root;
        start.UseShellExecute = false;
        start.CreateNoWindow = true;
        start.WindowStyle = ProcessWindowStyle.Hidden;
        // The desktop launcher always uses its own selected port,
        // regardless of shell variables left by development tests.
        start.EnvironmentVariables["PORT"] = port.ToString();
        start.EnvironmentVariables.Remove("ATELIER_DATA_DIR");
        start.EnvironmentVariables.Remove("ATELIER_NO_BROWSER");
        Process child = Process.Start(start);
        Log("Started server PID=" + child.Id + " port=" + port);
        for (int i = 0; i < 80; i++) {
            if (Check(port) == Probe.Ours) return;
            if (child.HasExited) throw new Exception("Le serveur s'est arrete (code " + child.ExitCode + "). Lancez Demarrer.cmd pour afficher la cause precise. Vos decks sont conserves.");
            Thread.Sleep(250);
        }
        throw new Exception("Le serveur met trop de temps a demarrer. Reessayez dans quelques secondes.");
    }
    // Reuse a current server, replace an outdated one, or take the first free port.
    static int Serve(string node, int first, int last) {
        for (int port = first; port <= last; port++) {
            Probe state = Check(port);
            Log("Port " + port + ": " + state);
            if (state == Probe.Ours) return port;
            if (state == Probe.OursStale) { Stop(port); Start(node, port); return port; }
            if (state == Probe.Free) { Start(node, port); return port; }
        }
        throw new Exception("Les ports " + first + " a " + last + " sont utilises par d'autres programmes. Fermez-en un puis relancez Atelier Proxy.");
    }
    [STAThread]
    static int Main(string[] args) {
        try {
            Diagnostic = Array.IndexOf(args, "--diagnose") >= 0;
            int first = FirstPort, last = LastPort;
            foreach (string arg in args) {
                if (Diagnostic && arg.StartsWith("--test-port=")) {
                    int testPort;
                    if (!int.TryParse(arg.Substring(12), out testPort) || testPort < 1024 || testPort > 65535)
                        throw new Exception("Port de test invalide.");
                    // Diagnostics probe three ports so tests can cover the fallback.
                    first = testPort; last = testPort + 2;
                }
            }
            if (!File.Exists(Path.Combine(Root, "dist", "index.html")) || !File.Exists(Path.Combine(Root, "server", "index.mjs")))
                throw new Exception("Conservez Atelier Proxy.exe dans son dossier d'application. Utilisez le raccourci du menu Demarrer pour y acceder.");
            string node = FindNode(), browser = FindBrowser();
            Log("Node: " + node);
            if (Array.IndexOf(args, "--self-test") >= 0) return 0;
            int port;
            using (var mutex = new Mutex(false, @"Local\AtelierProxyLauncher")) {
                bool owned = false;
                try {
                    try { owned = mutex.WaitOne(30000); } catch (AbandonedMutexException) { owned = true; }
                    if (!owned) throw new Exception("Un lancement est deja en cours. Reessayez dans quelques secondes.");
                    port = Serve(node, first, last);
                } finally { if (owned) mutex.ReleaseMutex(); }
            }
            Log("READY: " + Base(port));
            if (Diagnostic) return 0;
            var window = new ProcessStartInfo(browser, "--app=http://localhost:" + port);
            window.UseShellExecute = false;
            Process.Start(window);
            return 0;
        } catch (Exception e) {
            Log("ERROR: " + e.Message);
            if (!Diagnostic && Array.IndexOf(args, "--self-test") < 0) MessageBox.Show(e.Message, "Atelier Proxy", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
