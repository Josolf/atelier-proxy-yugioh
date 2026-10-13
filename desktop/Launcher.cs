using System;
using System.IO;
using System.Net;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;

internal static class Launcher {
    static int Port = 3000;
    static string Url { get { return "http://localhost:" + Port; } }
    // Probe the actual IPv4 listener directly. On some Windows installations
    // localhost first tries IPv6 and exceeds the launcher's short timeout.
    static string HealthUrl { get { return "http://127.0.0.1:" + Port + "/api/health"; } }
    static string Root = AppDomain.CurrentDomain.BaseDirectory;
    static bool Diagnostic = false;
    static void Log(string message) {
        if (!Diagnostic) return;
        Directory.CreateDirectory(Path.Combine(Root, ".cache"));
        File.AppendAllText(Path.Combine(Root, ".cache", "launcher-diagnostic.log"), DateTime.Now.ToString("s") + " " + message + Environment.NewLine);
    }
    static string FindNode() {
        string bundled = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), @".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe");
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
    static bool Ready() {
        try {
            var request = (HttpWebRequest)WebRequest.Create(HealthUrl);
            request.Timeout = 3000;
            request.ReadWriteTimeout = 3000;
            request.Proxy = null;
            using (var response = request.GetResponse())
            using (var reader = new StreamReader(response.GetResponseStream())) {
                string text = reader.ReadToEnd();
                if (!text.Contains("\"app\":\"atelier-proxy\"") || !text.Contains("\"version\":2"))
                    throw new InvalidOperationException("Le port 3000 est utilise par un autre programme ou une ancienne version. Fermez son serveur puis relancez Atelier Proxy.");
                return true;
            }
        } catch (WebException) { return false; }
    }
    [STAThread]
    static int Main(string[] args) {
        try {
            Diagnostic = Array.IndexOf(args, "--diagnose") >= 0;
            foreach (string arg in args) {
                if (Diagnostic && arg.StartsWith("--test-port=")) {
                    int testPort;
                    if (!int.TryParse(arg.Substring(12), out testPort) || testPort < 1024 || testPort > 65535)
                        throw new Exception("Port de test invalide.");
                    Port = testPort;
                }
            }
            Log("Probe: " + HealthUrl);
            if (!File.Exists(Path.Combine(Root, "dist", "index.html")) || !File.Exists(Path.Combine(Root, "server", "index.mjs")))
                throw new Exception("Conservez Atelier Proxy.exe dans son dossier d'application. Utilisez le raccourci du menu Demarrer pour y acceder.");
            string node = FindNode(), browser = FindBrowser();
            Log("Node: " + node);
            if (Array.IndexOf(args, "--self-test") >= 0) return 0;
            using (var mutex = new Mutex(false, @"Local\AtelierProxyLauncher")) {
                bool owned = false;
                try {
                    try { owned = mutex.WaitOne(30000); } catch (AbandonedMutexException) { owned = true; }
                    if (!owned) throw new Exception("Un lancement est deja en cours. Reessayez dans quelques secondes.");
                    if (!Ready()) {
                        var start = new ProcessStartInfo(node, "\"" + Path.Combine(Root, "server", "index.mjs") + "\" --production");
                        start.WorkingDirectory = Root;
                        start.UseShellExecute = false;
                        start.CreateNoWindow = true;
                        start.WindowStyle = ProcessWindowStyle.Hidden;
                        // The desktop launcher always uses its own selected port,
                        // regardless of shell variables left by development tests.
                        start.EnvironmentVariables["PORT"] = Port.ToString();
                        Process child = Process.Start(start);
                        Log("Started server PID=" + child.Id);
                        bool ready = false;
                        for (int i = 0; i < 80; i++) {
                            if (Ready()) { ready = true; break; }
                            if (child.HasExited) throw new Exception("Le serveur s'est arrete (code " + child.ExitCode + "). Lancez Demarrer.cmd pour afficher la cause precise. Vos decks sont conserves.");
                            Thread.Sleep(250);
                        }
                        if (!ready) throw new Exception("Le serveur met trop de temps a demarrer. Reessayez dans quelques secondes.");
                    }
                } finally { if (owned) mutex.ReleaseMutex(); }
            }
            Log("READY: " + HealthUrl);
            if (Diagnostic) return 0;
            var window = new ProcessStartInfo(browser, "--app=" + Url);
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
