// Maxwell · POD Studio local job record and verified image viewer.
// Never expose the workspace as a WebView folder or run commands from a message.
using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;

sealed partial class MaxwellBridge {
  public sealed class Request {
    public string op {get;set;}
    public string title {get;set;}
    public string note {get;set;}
    public string id {get;set;}
    public string spu {get;set;} public string color {get;set;}
    public string space {get;set;} public string purpose {get;set;} public string ticket {get;set;}
    public string provider {get;set;}
    public string stage {get;set;}
    public string mode {get;set;}
    public string source {get;set;}
    public string parent {get;set;}
    public string input {get;set;}
    public string art {get;set;}
    public bool proxy {get;set;} public string url {get;set;} public string token {get;set;}
    public string[] extra {get;set;}
  }
  public sealed class Job {
    public int schema {get;set;} public int done {get;set;} public int total {get;set;}
    public string id {get;set;} public string title {get;set;} public string agent {get;set;} public string status {get;set;} public string note {get;set;} public string updated {get;set;} public string created {get;set;} public string brief {get;set;}
    public string spu {get;set;} public string color {get;set;}
    public string space {get;set;} public string purpose {get;set;} public string ticket {get;set;}
    public string provider {get;set;}
    public string stage {get;set;}
    public string source {get;set;}
    public string parent {get;set;}
    public string result {get;set;}
    public string prompt {get;set;}
    public string mode {get;set;}
    public string sourceHash {get;set;}
    public string attempt {get;set;}
    public string[] images {get;set;}
    public Event[] history {get;set;}
  }
  public sealed class Event { public string at {get;set;} public string status {get;set;} public string note {get;set;} public int done {get;set;} }
  public sealed class ImageRow { public string id {get;set;} public string product {get;set;} public string role {get;set;} public string revision {get;set;} public string path {get;set;} public string sha {get;set;} public string review {get;set;} public string size {get;set;} public string created {get;set;} }
  public sealed class Gallery { public int schema {get;set;} public ImageRow[] images {get;set;} }
  readonly CoreWebView2 core;
  readonly string root, origin;
  readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=32*1024*1024,RecursionLimit=12};
  readonly Dictionary<string,string> media=new Dictionary<string,string>();
  string last;
  const string album="06_CSV/Maxwell-gallery.json", folder=".maxwell/jobs";
  public MaxwellBridge(CoreWebView2 view,string host,string project){
    core=view;origin="https://"+host;root=Path.GetFullPath(project);
    core.Settings.IsWebMessageEnabled=true;
    core.AddWebResourceRequestedFilter("https://media.maxwell.invalid/Maxwell-media/*",CoreWebView2WebResourceContext.All);
    core.WebResourceRequested+=ReadImage;
    core.WebMessageReceived+=Receive;
  }
  string Local(string relative){
    var path=root;
    foreach(var part in relative.Split('/')){
      if(String.IsNullOrWhiteSpace(part)||part=="."||part==".."||part.EndsWith(".")||part.EndsWith(" ")||
         part.IndexOfAny(Path.GetInvalidFileNameChars())>=0)throw new IOException("Invalid segment");
      path=Path.Combine(path,part);
      if((Directory.Exists(path)||File.Exists(path))&&(File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)
        throw new IOException("Links are excluded");
    }
    return path;
  }
  static string Read(string f,int limit){
    using(var input=new FileStream(f,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete)){
      if(input.Length>limit)throw new IOException("Record too large");
      using(var reader=new StreamReader(input,Encoding.UTF8))return reader.ReadToEnd();
    }
  }
  string Enqueue(Request req){
    string title=(req.title??"").Trim(),note=(req.note??"").Trim();
    if(title.Length<1||title.Length>120||note.Length<1||note.Length>8000)throw new ArgumentException();
    Directory.CreateDirectory(Local(folder));
    string id="brief-"+Guid.NewGuid().ToString("N").Substring(0,12);
    string now=DateTime.UtcNow.ToString("o");
    var record=new Job{schema=1,id=id,space=req.space,spu=req.spu,color=req.color,purpose=req.purpose,ticket=req.ticket,title=title,brief=note,note=note,status="queued",agent="",total=1,created=now,updated=now,
      history=new[]{new Event{at=now,status="queued",note=note}},images=new string[0]};
    string target=Local(folder+"/"+id+".json"),temp=target+".tmp";
    File.WriteAllText(temp,json.Serialize(record),new UTF8Encoding(false));
    File.Move(temp,target);
    core.PostWebMessageAsJson(json.Serialize(new{type="queued",id=id,launch=req.op=="execute"}));
    return id;
  }
  void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs e){
    var page=e.Source.Split('#')[0];
    if(page!=origin+"/index.html")return;
    try{
      var raw=e.WebMessageAsJson;
      if(raw.Length>72*1024*1024)throw new InvalidDataException();
      var req=wire.Deserialize<Request>(raw);
      if(req.op=="webref"||req.op=="webimage"||req.op=="execute"||req.op=="stop"||req.op=="detect"||req.op=="recover"){
        if(req.op=="execute"&&String.IsNullOrEmpty(req.id))req.id=Enqueue(req);
        RunStep(req);return;
      }
      if(req.op=="enqueue")Enqueue(req);
      else if(req.op!="poll"&&req.op!="refresh")return;
      Snapshot(req.op!="poll");
    }catch(Exception){
      last=null;
      core.PostWebMessageAsJson(json.Serialize(new{type="problem",message="工作区读写失败，请检查任务目录、清单格式和文件权限。"}));
    }
  }
  void Snapshot(bool force){
    string path=Local(folder), list=Local(album);
    string[] files=Directory.Exists(path)?Directory.GetFiles(path,"*.json"):new string[0];
    Array.Sort(files,StringComparer.Ordinal);
    var stamp=new StringBuilder();
    foreach(string file in files.Concat(new[]{list})){
      var f=new FileInfo(file);
      if(f.Exists)stamp.Append(f.Name).Append('|').Append(f.LastWriteTimeUtc.Ticks).Append('|').Append(f.Length).Append(';');
    }
    var version=stamp.ToString();
    if(!force&&version==last)return;
    var jobs=new List<Job>();var issues=new List<string>();
    foreach(var f in files){
      try{
        var j=json.Deserialize<Job>(Read(Local(folder+"/"+Path.GetFileName(f)),256*1024));
        if(j==null||j.schema!=1||!Regex.IsMatch(j.id,@"^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$")||
           j.id+".json"!=Path.GetFileName(f)||j.done<0||j.total<1||j.done>j.total||
           !new[]{"queued","running","blocked","failed","done"}.Contains(j.status))throw new InvalidDataException();
        jobs.Add(j);
      }catch{issues.Add("无法读取任务 "+Path.GetFileName(f));}
    }
    var images=new List<ImageRow>();media.Clear();
    if(File.Exists(list)){
      var g=json.Deserialize<Gallery>(Read(list,4*1024*1024));
      if(g==null||g.schema!=1||g.images==null)throw new InvalidDataException();
      foreach(var img in g.images){
        try{
          if(!img.path.StartsWith("04_成图/",StringComparison.Ordinal)||!Regex.IsMatch(img.path,@"(?i)\.(png|jpe?g|webp)\z")||
            !Regex.IsMatch(img.sha,@"^[0-9a-f]{64}\z")||!File.Exists(Local(img.path)))throw new IOException();
          media[img.sha]=img.path;
          images.Add(img);
        }catch{issues.Add("图片路径无效或文件缺失，请刷新图片清单");}
      }
    }
    core.PostWebMessageAsJson(json.Serialize(new{type="snapshot",jobs=jobs,images=images,issues=issues,root=root}));
    last=version;
  }
  // Maxwell · only a hash registered in the gallery can become a preview.
  async void ReadImage(object sender,CoreWebView2WebResourceRequestedEventArgs e){
    var defer=e.GetDeferral();
    try{
      var token=new Uri(e.Request.Uri).AbsolutePath.Substring("/Maxwell-media/".Length);
      string relative;
      if(!media.TryGetValue(token,out relative))throw new IOException();
      var bytes=await Task.Run(()=>{
        string f=Local(relative);
        if(new FileInfo(f).Length>64*1024*1024)throw new IOException();
        byte[] data=File.ReadAllBytes(f);
        using(var h=SHA256.Create()){
          string digest=BitConverter.ToString(h.ComputeHash(data)).Replace("-","").ToLowerInvariant();
          if(digest!=token)throw new IOException();
        }
        return data;
      });
      var ext=Path.GetExtension(relative).ToLowerInvariant();
      string mime=ext==".png"?"png":ext==".webp"?"webp":"jpeg";
      e.Response=core.Environment.CreateWebResourceResponse(new MemoryStream(bytes,false),200,"OK",
        "Access-Control-Allow-Origin: https://studio.maxwell.test\r\nContent-Type: image/"+mime+"\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store");
    }catch(Exception err){
      System.Diagnostics.Debug.WriteLine(err.Message);
#if CHECK_BUILD
      File.AppendAllText(Path.Combine(root,"image-error.log"),err.ToString());
#endif
      try{e.Response=core.Environment.CreateWebResourceResponse(null,404,"Not found","Cache-Control: no-store");}catch{}
    }finally{defer.Complete();}
  }
}
