// PODFLOW · Maxwell · MIT · desktop-only update bridge and launch handoff.
using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

static class PODFLOWRelease {
  public sealed class Pointer {
    public string slot {get;set;}
    public string version {get;set;}
    public string channel {get;set;}
    public string backup {get;set;}
  }
  public static string Code(){
    string bin=AppDomain.CurrentDomain.BaseDirectory;
    return Path.GetFullPath(File.Exists(Path.Combine(bin,"tools","agent.cjs"))?bin:Path.Combine(bin,"..","..")).TrimEnd('\\');
  }
  public static string Workspace(string code){
    var dir=new DirectoryInfo(code);
    if(Regex.IsMatch(dir.Name,@"^[a-f0-9]{16}\z")&&dir.Parent!=null&&dir.Parent.Name=="releases"&&
        dir.Parent.Parent.Name==".local")return dir.Parent.Parent.Parent.FullName;
    return code;
  }
  public static string Active(string root){
    try{
      string file=Path.Combine(root,".local","podflow-active.json");
      if(!File.Exists(file))return null;
      var item=new JavaScriptSerializer().Deserialize<Pointer>(File.ReadAllText(file));
      if(!Regex.IsMatch(item.slot??"",@"^[a-f0-9]{16}\z")||
        !Regex.IsMatch(item.version??"",@"^\d{1,6}\.\d{1,6}\.\d{1,6}\z"))return null;
      var dir=Path.Combine(root,".local","releases",item.slot,"dist","PODFLOW-"+item.version);
      var exe=Path.Combine(dir,"PODFLOW.exe");
      if(File.Exists(exe)&&File.Exists(Path.Combine(dir,"app","index.html")))return exe;
    }catch{}
    return null;
  }
  public static readonly bool Staging=Array.IndexOf(Environment.GetCommandLineArgs(),"--podflow-stage")>=0;
  public static bool Forward(){
    if(Staging)return false;
    var exe=Active(Workspace(Code()));
    if(String.IsNullOrEmpty(exe)||String.Equals(exe,Application.ExecutablePath,StringComparison.OrdinalIgnoreCase))return false;
    var args=Environment.GetCommandLineArgs();
    var view=Array.IndexOf(args,"--agents")>=0?"--agents":Array.IndexOf(args,"--themes")>=0?"--themes":"--review";
    Process.Start(new ProcessStartInfo(exe,view){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(exe)});
    return true;
  }
  // Probe a real WebView under the same user profile. The old window stays
  // open until the new one has read the exact same logical workspace.
  public static async Task<bool> Ready(CoreWebView2 core){
    var code=Code();
    if(Workspace(code)==code)return false;
    var cancelled=Path.Combine(code,"cancelled");
    var file=Path.Combine(code,".local","podflow-ready.json");
    bool sent=false;
    var until=DateTime.UtcNow.AddSeconds(85);
    while(DateTime.UtcNow<until&&!File.Exists(cancelled)){
      if(!sent){
        var digest=await core.ExecuteScriptAsync("window.PODFLOWBootDigest||''");
        if(Regex.IsMatch(digest,"^\"[0-9a-f]{64}\"$")){
          var info=new{pid=Process.GetCurrentProcess().Id,digest=digest.Trim('"')};
          File.WriteAllText(file+".tmp",new JavaScriptSerializer().Serialize(info));
          File.Move(file+".tmp",file);sent=true;
        }
      }
      if(sent&&String.Equals(Active(Workspace(code)),Application.ExecutablePath,StringComparison.OrdinalIgnoreCase))return true;
      await Task.Delay(150);
    }
    return false;
  }
}
sealed partial class PODFLOWBridge {
  readonly Form window;
  readonly string codeRoot;
  bool checking,applying;
  string checkedChannel,checkedCommit;
  sealed class Result {
    public string phase {get;set;}
    public string status {get;set;}
    public string channel {get;set;}
    public Release remote {get;set;}
  }
  sealed class Release {public string commit {get;set;}}
  void UpdateError(string text){
    try{core.PostWebMessageAsJson(json.Serialize(new{type="podflowUpdate",phase="error",message=text}));}catch{}
  }
  async Task Capture(string file){
    // Read short chunks rather than sending an entire image library through
    // a single WebView message. A workspace can exceed the 72 MB job limit.
    using(var s=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None,65536,true))
    using(var w=new StreamWriter(s,new UTF8Encoding(false,true),65536)){
      for(int i=0;;i++){
        var part=await core.ExecuteScriptAsync("PODFLOWUpdates.chunk("+i+")");
        var value=json.Deserialize<string>(part);
        if(value==null)throw new IOException();
        if(value.Length==0)break;
        await w.WriteAsync(value);
      }
    }
  }
  async void Update(Request req){
    bool apply=req.op=="applyUpdate";
    if(checking||applying){UpdateError("已有更新操作，请等待本次操作完成。");return;}
    if(req.mode!="stable"&&req.mode!="beta"){UpdateError("请选择正式版或测试版。");return;}
    if(apply&&(starting||checkedChannel!=req.mode||req.id!=checkedCommit||
        !Regex.IsMatch(req.id??"",@"^[0-9a-f]{40}\z"))){
      UpdateError(starting?"还有任务在执行，请稍后更新。":"版本信息已过期，请重新检查。");return;
    }
    checking=!apply;applying=apply;checkedChannel=null;checkedCommit=null;
    string source=null;bool done=false;
    try{
      var script=Path.Combine(codeRoot,"tools","update.cjs");
      var args="\""+script+"\" "+(apply?"apply ":"check ")+req.mode;
      if(apply){
        var key=Guid.NewGuid().ToString("N");
        Directory.CreateDirectory(Local(".local"));
        source=Local(".local/workspace-"+key+".tmp");
        await Capture(source);
        args+=" "+req.id+" "+key;
      }
      var info=new ProcessStartInfo(Node(),args){
        CreateNoWindow=true,UseShellExecute=false,WorkingDirectory=root,
        RedirectStandardOutput=true,RedirectStandardError=true,
        StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8
      };
      using(var process=Process.Start(info)){
        var errors=process.StandardError.ReadToEndAsync();
        string line;bool terminal=false;
        while((line=await process.StandardOutput.ReadLineAsync())!=null){
          if(line.Length>32768)throw new InvalidDataException();
          var item=json.Deserialize<Result>(line);
          if(item.phase=="checked"&&!apply){
            if(item.status=="available"){checkedChannel=item.channel;checkedCommit=item.remote.commit;}
            terminal=true;
          }
          if(item.phase=="error")terminal=true;
          if(item.phase=="installed"&&apply)done=terminal=true;
          core.PostWebMessageAsJson(line);
        }
        await errors;
        if(!terminal)UpdateError("更新程序意外退出，当前工作台仍可使用。");
      }
    }catch{UpdateError("无法完成更新，请检查本机 Node.js、存储空间和目录权限。");}
    finally{
      if(source!=null)try{File.Delete(source);}catch{}
      checking=false;applying=false;
      if(done&&!window.IsDisposed)window.Close();
    }
  }
}
