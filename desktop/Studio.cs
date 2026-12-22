// maxwell POD Studio | Windows x64
using System;
using System.IO;
using System.Reflection;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Drawing;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
[assembly:AssemblyTitle("maxwell POD Studio")]
[assembly:AssemblyProduct("maxwell POD Studio")]
[assembly:AssemblyCompany("maxwell")]
[assembly:AssemblyVersion("0.3.0.0")]

sealed class Studio : Form {
  readonly WebView2 web = new WebView2();
  const string host = "studio.maxwell.test";
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr handle,int cmd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr handle);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr handle);

  [STAThread]
  static void Main(){
    SetProcessDPIAware();
    using(var current = Process.GetCurrentProcess()){
      foreach(var other in Process.GetProcessesByName(current.ProcessName)){
        using(other){
          if(other.Id == current.Id || other.SessionId != current.SessionId) continue;
          var h = other.MainWindowHandle;
          if(h == IntPtr.Zero) continue;
          if(IsIconic(h)) ShowWindowAsync(h,9);
          SetForegroundWindow(h);
          return;
        }
      }
    }
    Application.EnableVisualStyles();
    Application.SetCompatibleTextRenderingDefault(false);
    Application.Run(new Studio());
  }

  Studio(){
    Text="maxwell POD Studio";
    Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
    StartPosition=FormStartPosition.CenterScreen;
    MinimumSize=new Size(820,600);
    Size=new Size(1440,960);
    WindowState=FormWindowState.Maximized;
    web.Dock=DockStyle.Fill;
    Controls.Add(web);
    Shown+=Launch;
  }
  async void Launch(object sender,EventArgs ev){
    try{
      string folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"app");
      if(!File.Exists(Path.Combine(folder,"index.html"))) throw new FileNotFoundException("缺少 app 目录。请完整解压桌面程序包。");
      string profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"maxwell","POD Studio","Profile");
#if CHECK_BUILD
      profile=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"CheckProfile-"+Guid.NewGuid().ToString("N"));
#endif
      var environment=await CoreWebView2Environment.CreateAsync(null,profile);
      await web.EnsureCoreWebView2Async(environment);
      var core=web.CoreWebView2;
      core.SetVirtualHostNameToFolderMapping(host,folder,CoreWebView2HostResourceAccessKind.Deny);
      core.Settings.AreDevToolsEnabled=false;
      core.Settings.IsStatusBarEnabled=false;
      core.Settings.AreDefaultContextMenusEnabled=false;
      core.Settings.IsZoomControlEnabled=true;
      core.Settings.IsWebMessageEnabled=false;
      core.NewWindowRequested+=(s,e)=>e.Handled=true;
      core.NavigationStarting+=(s,e)=>{if(!e.Uri.StartsWith("https://"+host+"/index.html",StringComparison.Ordinal))e.Cancel=true;};
      core.DownloadStarting+=Save;
#if CHECK_BUILD
      core.NavigationCompleted+=async(s,e)=>{
        for(int i=0;i<60;i++){
          await System.Threading.Tasks.Task.Delay(160);
          var count=await core.ExecuteScriptAsync("document.querySelectorAll('dialog[open] .pan img').length");
          if(count=="3"){
            await core.ExecuteScriptAsync("document.querySelector('dialog').close(); document.querySelector('nav button[data-go=\\\"3\\\"]').click();");
            await System.Threading.Tasks.Task.Delay(900);
            using(var stream=File.Create(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"verify.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,stream);
            File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"verify.txt"),await core.ExecuteScriptAsync("JSON.stringify([document.querySelectorAll('#catlist .topic').length,document.getElementById('proof').width])"));
            break;
          }
        }
        Close();
      };
#endif
      var start=Array.IndexOf(Environment.GetCommandLineArgs(),"--themes")>=0?"themes":"review";
      core.Navigate("https://"+host+"/index.html#"+start);
    }catch(Exception ex){
#if CHECK_BUILD
      File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"error.txt"),ex.ToString());
#else
      MessageBox.Show("工作台未能启动。请确认文件完整，且本机有 Microsoft Edge WebView2 运行时。\r\n"+ex.Message,Text,MessageBoxButtons.OK,MessageBoxIcon.Information);
#endif
      Close();
    }
  }
  void Save(object sender,CoreWebView2DownloadStartingEventArgs e){
    var deferral=e.GetDeferral();
    BeginInvoke(new Action(()=>{
      try{
        using(var dlg=new SaveFileDialog()){
          dlg.FileName=Path.GetFileName(e.ResultFilePath);
          dlg.OverwritePrompt=true;
          if(dlg.ShowDialog(this)==DialogResult.OK)e.ResultFilePath=dlg.FileName;
          else e.Cancel=true;
        }
      }finally{deferral.Complete();}
    }));
  }
}
