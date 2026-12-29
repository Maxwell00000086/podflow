// PODFLOW · Maxwell · MIT · one local Node entry point. User text and images go over stdin, never the command line.
using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
sealed partial class PODFLOWBridge {
  readonly JavaScriptSerializer wire=new JavaScriptSerializer{MaxJsonLength=72*1024*1024,RecursionLimit=6};
  bool detecting,starting;
  string Node(){
    var candidates=new[]{
      Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs"),
      Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","nodejs")
    };
    foreach(var folder in System.Linq.Enumerable.Concat(candidates,(Environment.GetEnvironmentVariable("PATH")??"").Split(';'))){
      if(!Path.IsPathRooted(folder))continue;
      var file=Path.Combine(folder,"node.exe");
      if(File.Exists(file)&&!Path.GetFullPath(file).StartsWith(root.TrimEnd('\\')+"\\",StringComparison.OrdinalIgnoreCase))return file;
    }
    throw new FileNotFoundException("缺少 Node.js，请运行 Setup.cmd 并重启工作台。");
  }
  string InvokeRunner(string message,bool web,bool monitor){
    var file=codeRoot==root?Local("tools/runner.cjs"):Path.Combine(codeRoot,"tools","runner.cjs");
    if(!File.Exists(file))throw new FileNotFoundException("缺少 tools/runner.cjs，请确认仓库完整。");
    var info=new ProcessStartInfo(Node(),"\""+file+"\""){
      UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=root,
      RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
      StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8
    };
    info.EnvironmentVariables["PODFLOW_WEB_HOST"]=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"PODFLOW.Web.exe");
    using(var p=Process.Start(info)){
      var output=p.StandardOutput.ReadToEndAsync();
      // PODFLOW · Maxwell · monitor our own runner, never infer a stalled process from a quiet image model.
      long lastPulse=Stopwatch.GetTimestamp();
      p.ErrorDataReceived+=(sender,e)=>{
        if(e.Data=="PODFLOW-pulse")System.Threading.Interlocked.Exchange(ref lastPulse,Stopwatch.GetTimestamp());
      };
      p.BeginErrorReadLine();
      var bytes=Encoding.UTF8.GetBytes(message);
      // Keep the watchdog running even if the child never reads a large image attachment.
      var input=Task.Run(()=>{
        try{p.StandardInput.BaseStream.Write(bytes,0,bytes.Length);}
        finally{p.StandardInput.Close();}
      });
      while(!p.WaitForExit(5000)){
        if(!monitor||(Stopwatch.GetTimestamp()-System.Threading.Interlocked.Read(ref lastPulse))<180L*Stopwatch.Frequency)continue;
        if(p.HasExited)break;
        // This process was launched by this window. Never select tasks by executable name.
        var end=new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"taskkill.exe"),"/PID "+p.Id+" /T /F"){
          CreateNoWindow=true,UseShellExecute=false
        };
        try{using(var child=Process.Start(end))child.WaitForExit(6000);}catch{}
        if(!p.WaitForExit(2000))throw new TimeoutException("执行器 3 分钟未响应，无法确认已停止。请先核对 Codex 会话，不要重复提交。");
        throw new TimeoutException("执行器 3 分钟未响应，已中断本轮。请检查已发结果，再继续未派发的编号。");
      }
      if(!input.Wait(5000)||!output.Wait(5000))throw new TimeoutException("执行器已退出但未交回结果，请在进度页核对本轮记录。");
      var reply=output.Result.Trim();
      if(reply.Length==0||reply.Length>(web?18*1024*1024:8192))throw new Exception("Unexpected runner reply");
      return reply;
    }
  }
  async void RunStep(Request request){
    bool web=request.op=="shopfiles"||request.op=="webref"||request.op=="webimage";
    bool probe=request.op=="detect",start=request.op=="execute"||request.op=="continueBatch"||request.op=="recover";
    if(probe&&detecting)return;
    if(start&&starting){
      core.PostWebMessageAsJson(json.Serialize(new{type="runIssue",message="已有任务在运行，新需求保留在列表中。"}));
      return;
    }
    if(probe)detecting=true;
    if(start)starting=true;
    try{
      var reply=await Task.Run(()=>InvokeRunner(wire.Serialize(request),web,start));
      if(request.op=="chromePrepare"&&reply.Contains("\"chromeReady\"")){
        var dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"maxwell","PODFLOW","ChromeConnector");
        if(Directory.Exists(dir))Process.Start(new ProcessStartInfo(dir){UseShellExecute=true});
        var paths=new[]{Environment.SpecialFolder.ProgramFiles,Environment.SpecialFolder.ProgramFilesX86,Environment.SpecialFolder.LocalApplicationData};
        foreach(var known in paths){
          var chrome=Path.Combine(Environment.GetFolderPath(known),"Google","Chrome","Application","chrome.exe");
          if(File.Exists(chrome)){
            try{Process.Start(new ProcessStartInfo(chrome,"chrome://extensions/"){UseShellExecute=false});}catch{}
            break;
          }
        }
      }
      core.PostWebMessageAsJson(reply);
      if(!probe&&!web)Snapshot(true);
    }catch(Exception ex){
      var msg=(ex is FileNotFoundException||ex is TimeoutException)?ex.Message:"无法启动本地执行器。请检查 Node.js 版本、目录权限和工具文件。";
      try{core.PostWebMessageAsJson(json.Serialize(new{type=request.op=="shopfiles"?"shopfiles":web?"webdata":"runIssue",token=request.token,message=msg}));}catch{}
    }finally{
      if(probe)detecting=false;
      if(start)starting=false;
    }
  }
}
