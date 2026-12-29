// PODFLOW · Maxwell · MIT · Windows x64
using System;
using System.IO;
using System.Reflection;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Drawing;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
[assembly:AssemblyTitle("PODFLOW")]
[assembly:AssemblyProduct("PODFLOW")]
[assembly:AssemblyCompany("Maxwell")]
[assembly:AssemblyCopyright("Copyright © 2026 Maxwell · MIT")]
[assembly:AssemblyVersion("0.15.0.0")]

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
    #if !CHECK_BUILD
    if(PODFLOWRelease.Forward())return;
    using(var current = Process.GetCurrentProcess()){
      foreach(var other in Process.GetProcessesByName(current.ProcessName)){
        using(other){
          if(other.Id == current.Id || other.SessionId != current.SessionId) continue;
          try{if(!String.Equals(other.MainModule.FileName,Application.ExecutablePath,StringComparison.OrdinalIgnoreCase))continue;}catch{continue;}
          var h = other.MainWindowHandle;
          if(h == IntPtr.Zero) continue;
          if(IsIconic(h)) ShowWindowAsync(h,9);
          SetForegroundWindow(h);
          return;
        }
      }
    }
    #endif
    Application.EnableVisualStyles();
    Application.SetCompatibleTextRenderingDefault(false);
    Application.Run(new Studio());
  }

  Studio(){
    Text="PODFLOW";
    Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
    StartPosition=FormStartPosition.CenterScreen;
    MinimumSize=new Size(820,600);
    Size=new Size(1440,960);
    WindowState=FormWindowState.Maximized;
    if(PODFLOWRelease.Staging){Opacity=0;ShowInTaskbar=false;}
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
      // PODFLOW · a portable copy owns its own feed. dist/PODFLOW-0.15.0 uses the source workspace.
      string appHome=AppDomain.CurrentDomain.BaseDirectory;
      string code=PODFLOWRelease.Code();
      string project=PODFLOWRelease.Workspace(code);
#if CHECK_BUILD
      project=code=Path.Combine(appHome,"sandbox");
#endif
      new PODFLOWBridge(core,host,project,code,this);
      core.NewWindowRequested+=(s,e)=>e.Handled=true;
      core.NavigationStarting+=(s,e)=>{if(e.Uri.Split('#')[0]!="https://"+host+"/index.html")e.Cancel=true;};
      core.DownloadStarting+=Save;
#if CHECK_BUILD
      core.NavigationCompleted+=async(s,e)=>{
        try{await PODFLOWCheck.Run(core,appHome);}
        catch(Exception x){File.WriteAllText(Path.Combine(appHome,"error.txt"),x.ToString());}
        Close();
      };
#endif
      var start=Array.IndexOf(Environment.GetCommandLineArgs(),"--themes")>=0?"themes":"review";
      if(Array.IndexOf(Environment.GetCommandLineArgs(),"--agents")>=0)start="agents";
      if(PODFLOWRelease.Staging){
        start="updated";
        core.NavigationCompleted+=async (s,e)=>{
          try{
            if(!e.IsSuccess||!await PODFLOWRelease.Ready(core)){Close();return;}
            ShowInTaskbar=true;Opacity=1;Activate();
            var parser=new System.Web.Script.Serialization.JavaScriptSerializer();
            var pointer=parser.Deserialize<PODFLOWRelease.Pointer>(File.ReadAllText(Path.Combine(project,".local","podflow-active.json")));
            await core.ExecuteScriptAsync("PODFLOWUpdates.activated("+parser.Serialize(pointer.channel)+","+parser.Serialize(pointer.backup)+")");
          }catch{Close();}
        };
      }
      core.Navigate("https://"+host+"/index.html#"+start);
    }catch(Exception ex){
#if CHECK_BUILD
      File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"error.txt"),ex.ToString());
#else
      if(!PODFLOWRelease.Staging)MessageBox.Show("工作台未能启动。请确认文件完整，且本机有 Microsoft Edge WebView2 运行时。\r\n"+ex.Message,Text,MessageBoxButtons.OK,MessageBoxIcon.Information);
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
