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
  string InvokeRunner(string message,bool web){
    var file=Local("tools/runner.cjs");
    if(!File.Exists(file))throw new FileNotFoundException("缺少 tools/runner.cjs，请确认仓库完整。");
    var info=new ProcessStartInfo(Node(),"\""+file+"\""){
      UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=root,
      RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
      StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8
    };
    using(var p=Process.Start(info)){
      var output=p.StandardOutput.ReadToEndAsync();
      var errors=p.StandardError.ReadToEndAsync();
      var bytes=Encoding.UTF8.GetBytes(message);
      p.StandardInput.BaseStream.Write(bytes,0,bytes.Length);
      p.StandardInput.Close();
      p.WaitForExit();
      errors.Wait();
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
      var reply=await Task.Run(()=>InvokeRunner(wire.Serialize(request),web));
      core.PostWebMessageAsJson(reply);
      if(!probe&&!web)Snapshot(true);
    }catch(Exception ex){
      var msg=ex is FileNotFoundException?ex.Message:"无法启动本地执行器。请检查 Node.js 版本、目录权限和工具文件。";
      try{core.PostWebMessageAsJson(json.Serialize(new{type=request.op=="shopfiles"?"shopfiles":web?"webdata":"runIssue",token=request.token,message=msg}));}catch{}
    }finally{
      if(probe)detecting=false;
      if(start)starting=false;
    }
  }
}
