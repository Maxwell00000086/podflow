// PODFLOW · Maxwell · MIT · dedicated WebView2, separate from the trusted studio.
// The remote page never receives the desktop bridge, paths or a reference to other tabs.
using System;
using System.Diagnostics;
using System.IO;
using System.Drawing;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Reflection;
[assembly:AssemblyTitle("PODFLOW Web")]
[assembly:AssemblyCompany("Maxwell")]
[assembly:AssemblyCopyright("Copyright © 2026 Maxwell · MIT")]
[assembly:AssemblyVersion("0.15.0.0")]
sealed class PODFLOWWeb : Form {
  public sealed class Ticket {
    public int owner{get;set;}
    public string prompt{get;set;}
    public string variant{get;set;}
    public bool autoDownload{get;set;}
    public string[] files{get;set;}
  }
  const int Max=25*1024*1024;
#if CHECK_BUILD
  const string Origin="https://podflow-check.invalid";
#else
  const string Origin="https://chatgpt.com";
#endif
  readonly WebView2 browser=new WebView2();
  readonly Label status=new Label();
  readonly Timer timer=new Timer{Interval=1000};
  readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=70*1024*1024};
  readonly string destination=Path.GetFullPath("web-result.bin");
  readonly string home=AppDomain.CurrentDomain.BaseDirectory;
  readonly bool login,probe;
  readonly Ticket ticket;
  readonly string script;
  readonly Stopwatch life=Stopwatch.StartNew();
  CoreWebView2 page;
  CoreWebView2DownloadOperation transfer;
  bool ending,submitted,receiving,notified;
  string route;
  [STAThread]
  static void Main(string[] args){
#if CHECK_BUILD
    if(args.Length==1&&args[0]=="--fixture-check"){Emit("fixture-only");return;}
#endif
    if(args.Length!=1||!new[]{"--draw","--probe","--login"}.Contains(args[0]))return;
    Application.EnableVisualStyles();
    Application.SetCompatibleTextRenderingDefault(false);
    Environment.ExitCode=1;
    try{using(var win=new PODFLOWWeb(args[0]))Application.Run(win);}
    catch{Emit("host");}
  }
  static void Emit(string text){
    try{var output=Console.OpenStandardOutput();var data=Encoding.ASCII.GetBytes(text+"\n");output.Write(data,0,data.Length);output.Flush();}catch{}
  }
  PODFLOWWeb(string mode){
    login=mode=="--login";probe=mode=="--probe";
    if(!login){
      using(var input=new StreamReader(Console.OpenStandardInput(),Encoding.UTF8))ticket=json.Deserialize<Ticket>(input.ReadToEnd());
      if(ticket.owner<=0||ticket.files==null||ticket.files.Length>2||ticket.prompt==null||ticket.prompt.Length>20000)throw new InvalidDataException();
      if(!probe&&(!Regex.IsMatch(ticket.variant??"",@"^\d{1,3}/\d{1,3}\z")||ticket.prompt.Length==0||
        !Path.GetFileName(Environment.CurrentDirectory).StartsWith("PODFLOW-step-")||File.Exists(destination)))throw new InvalidDataException();
    }
    using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("PODFLOW.gpt"))
    using(var file=new StreamReader(stream,Encoding.UTF8))script="("+file.ReadToEnd()+"\n)";
    Text="PODFLOW · ChatGPT "+(login?"登录":probe?"连接检查":ticket.variant);
    Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
    Size=new Size(960,820);MinimumSize=new Size(600,500);
    StartPosition=FormStartPosition.WindowsDefaultLocation;
    status.Dock=DockStyle.Top;status.Height=48;status.Padding=new Padding(12,0,8,0);
    status.BackColor=Color.FromArgb(231,240,255);status.ForeColor=Color.FromArgb(28,65,136);
    status.TextAlign=ContentAlignment.MiddleLeft;
    status.Text=login?"PODFLOW  专用浏览器  /  仅在官方页面登录。完成后关闭此窗口，回工作台选图。":"PODFLOW  /  正在检查新会话。请勿切换对话或手动发送。";
    browser.Dock=DockStyle.Fill;
    Controls.Add(browser);Controls.Add(status);
#if CHECK_BUILD
    Opacity=0;ShowInTaskbar=false;
#endif
    Shown+=Open;
    FormClosing+=(s,e)=>{
      timer.Stop();
      if(!ending&&!login){ending=true;Emit("closed");}
      try{if(transfer!=null&&transfer.State==CoreWebView2DownloadState.InProgress)transfer.Cancel();}catch{}
    };
  }
  void Finish(string code){
    if(ending||IsDisposed)return;
    ending=true;timer.Stop();
    Environment.ExitCode=code=="saved"||probe&&code=="ready"?0:1;
    Emit(code);BeginInvoke(new Action(Close));
  }
  async void Open(object sender,EventArgs e){
    try{
      var profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"maxwell","PODFLOW","WebProfile");
#if CHECK_BUILD
      profile=Path.Combine(home,"WebFixtureProfile");
#endif
      if(!login){
        timer.Tick+=(s,a)=>{
          try{using(var owner=Process.GetProcessById(ticket.owner)){if(owner.HasExited){Finish("closed");return;}}}
          catch{Finish("closed");return;}
          if(life.Elapsed.TotalSeconds>(probe?56:880))Finish("timeout");
        };
        timer.Start();
      }
      var env=await CoreWebView2Environment.CreateAsync(null,profile);
      await browser.EnsureCoreWebView2Async(env);
      page=browser.CoreWebView2;
      page.Settings.AreHostObjectsAllowed=false;
      page.Settings.IsWebMessageEnabled=false;
      page.Settings.IsPasswordAutosaveEnabled=false;
      page.Settings.IsGeneralAutofillEnabled=false;
      page.Settings.AreDevToolsEnabled=false;
      page.NavigationCompleted+=(s,a)=>{
        if(login||ending||a.WebErrorStatus==CoreWebView2WebErrorStatus.OperationCanceled)return;
        if(a.HttpStatusCode==429)Finish("limit");
        else if(a.HttpStatusCode==401)Finish("login");
        else if(a.HttpStatusCode==403)Finish("challenge");
        else if(!a.IsSuccess||a.HttpStatusCode>=400)Finish("network");
      };
      page.NewWindowRequested+=(s,a)=>a.Handled=true;
      page.PermissionRequested+=(s,a)=>a.State=CoreWebView2PermissionState.Deny;
      page.NavigationStarting+=(s,a)=>{
        Uri uri;
        if(!Uri.TryCreate(a.Uri,UriKind.Absolute,out uri)||uri.Scheme!="https"||!uri.IsDefaultPort||uri.UserInfo!=""){a.Cancel=true;return;}
        if(uri.GetLeftPart(UriPartial.Authority)==Origin)return;
        if(login&&uri.Host=="accounts.google.com"){
          a.Cancel=true;status.Text="Google 登录请关闭此窗口，选择 Chrome · 使用现有登录。";return;
        }
        if(login&&(uri.Host.EndsWith(".openai.com")||new[]{"openai.com","appleid.apple.com","account.apple.com","login.live.com","login.microsoftonline.com"}.Contains(uri.Host)))return;
        a.Cancel=true;if(!login)Finish("login");
      };
      page.DownloadStarting+=Download;
#if CHECK_BUILD
      page.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
      page.WebResourceRequested+=(s,a)=>{
        if(a.Request.Uri.StartsWith("blob:"))return;
        var file=Path.Combine(home,"web-fixture.html");
        var bytes=a.Request.Uri==Origin+"/"?File.ReadAllBytes(file):new byte[0];
        a.Response=env.CreateWebResourceResponse(new MemoryStream(bytes),200,"OK","Content-Type: text/html; charset=utf-8");
      };
#endif
      page.Navigate(Origin+"/");
      if(login){
        page.SourceChanged+=(s,a)=>{status.Text="PODFLOW  /  "+new Uri(page.Source).GetLeftPart(UriPartial.Authority)+"  ·  登录后请关闭此窗口";};
        return;
      }
      await Work();
    }catch{Finish("host");}
  }
  async Task<string> Act(string action,object data){
    if(ending)return "closed";
    if(page.Source=="about:blank"||String.IsNullOrEmpty(page.Source))return "wait";
    var current=new Uri(page.Source);
    if(current.GetLeftPart(UriPartial.Authority)!=Origin)return "login";
    if(current.AbsolutePath!="/"){
      if(!submitted||!Regex.IsMatch(current.AbsolutePath,@"^/c/[A-Za-z0-9_-]+/?$")||route!=null&&route!=current.AbsolutePath)return "mismatch";
      route=current.AbsolutePath;
    }else if(route!=null)return "mismatch";
    var code=script+"("+json.Serialize(action)+","+json.Serialize(data)+","+json.Serialize(Origin)+")";
    var raw=await page.ExecuteScriptAsync(code);
    if(raw==null||raw.Length>32)return "layout";
    return json.Deserialize<string>(raw)??(action=="ready"?"wait":"missing");
  }
  async Task<bool> Until(string action,object data,string expected,int seconds,string error){
    var start=Stopwatch.StartNew();
    while(!ending&&start.Elapsed.TotalSeconds<seconds){
      var value=await Act(action,data);
      if(value==expected)return true;
      if(value!="wait"){Finish(value);return false;}
      await Task.Delay(550);
    }
    Finish(error);return false;
  }
  object Attachment(string name){
    if(!Regex.IsMatch(name,@"^(base|motif)\.(jpg|png|webp)\z"))throw new InvalidDataException();
    var f=new FileInfo(name);
    if(!f.Exists||f.Length>20*1024*1024||(f.Attributes&FileAttributes.ReparsePoint)!=0)throw new InvalidDataException();
    return new{name,mime="image/"+f.Extension.Substring(1).Replace("jpg","jpeg"),base64=Convert.ToBase64String(File.ReadAllBytes(name))};
  }
  async Task Work(){
    if(!await Until("ready",null,"ready",45,"layout"))return;
    if(probe){Finish("ready");return;}
    Emit("ready");
    status.Text="第 "+ticket.variant+" 张  /  核对本张附件与指令，请勿编辑。";
    // Actions with side effects are never retried after an ambiguous page response.
    if(await Act("compose",new{files=ticket.files.Select(Attachment).ToArray()})!="attached"){Finish("upload");return;}
    var data=new{prompt=ticket.prompt,count=ticket.files.Length};
    await Task.Delay(700);
    if(!await Until("type",data,"typed",95,"upload"))return;
    await Task.Delay(900);
    if(!await Until("send",data,"sent",95,"upload"))return;
    submitted=true;Emit("sent");
    status.Text="第 "+ticket.variant+" 张  /  已发送，正在等待图片。请勿更换会话。";
    var start=Stopwatch.StartNew();
    bool clicked=false,viewer=false;
    while(!ending&&!receiving){
      await Task.Delay(850);
      if(ending||receiving)return;
      var value=viewer?"image":await Act("result",data);
      if(value=="wait"){
        if(route==null&&start.Elapsed.TotalSeconds>90)Finish("missing");
        continue;
      }
      if(value!="image"){Finish(value);return;}
      if(!notified){
        start.Restart();
        status.Text="第 "+ticket.variant+" 张  /  "+(ticket.autoDownload?"正在使用网页的图片下载按钮。":"请点击这张图片的「下载」，完成后将自动关页。");
        notified=true;
        if(!ticket.autoDownload)Emit("waiting");
      }
      if(ticket.autoDownload&&!clicked){
        var result=await Act(viewer?"viewer":"download",data);
        if(result=="clicked")clicked=true;
        else if(result=="viewer")viewer=true;
        else if(result!="wait"){Finish(result);return;}
        if(!clicked&&start.Elapsed.TotalSeconds>20){Finish("download");return;}
      }
      if(clicked&&start.Elapsed.TotalSeconds>50){Finish("missing");return;}
    }
  }
  bool AllowedFile(string url){
    if(url.StartsWith("blob:"+Origin+"/",StringComparison.Ordinal))return true;
    Uri u;
    if(!Uri.TryCreate(url,UriKind.Absolute,out u)||u.Scheme!="https"||!u.IsDefaultPort||u.UserInfo!="")return false;
    return u.GetLeftPart(UriPartial.Authority)==Origin||u.Host.EndsWith(".oaiusercontent.com",StringComparison.Ordinal);
  }
  async void Download(object sender,CoreWebView2DownloadStartingEventArgs e){
    e.Handled=true;
    if(login||probe||ending||!submitted||receiving){e.Cancel=true;return;}
    receiving=true;
    var deferral=e.GetDeferral();
    try{
      var op=e.DownloadOperation;
      if(!AllowedFile(op.Uri)||op.TotalBytesToReceive>Max||!Regex.IsMatch(op.MimeType??"",@"^(image/(png|jpeg)|application/octet-stream)(;|$)",RegexOptions.IgnoreCase)
        ||await Act("accept",new{prompt=ticket.prompt})!="image"||File.Exists(destination)){
        e.Cancel=true;Finish("download");return;
      }
      transfer=op;
      e.ResultFilePath=destination;
      status.Text="正在保存本张原图并检查下载完整性…";
      op.BytesReceivedChanged+=(s,a)=>{if(op.BytesReceived>Max)op.Cancel();};
      op.StateChanged+=(s,a)=>Complete();
      BeginInvoke(new Action(Complete));
    }catch{e.Cancel=true;Finish("download");}
    finally{deferral.Complete();}
  }
  void Complete(){
    if(ending||transfer==null||transfer.State==CoreWebView2DownloadState.InProgress)return;
    try{
      var file=new FileInfo(destination);
      if(transfer.State!=CoreWebView2DownloadState.Completed||!file.Exists||file.Length>Max||file.Length!=transfer.BytesReceived)throw new InvalidDataException();
      using(var input=file.OpenRead())using(var image=Image.FromStream(input,false,true)){
        if(image.Width<256||image.Height<256||image.Width*(long)image.Height>32000000||
          (image.RawFormat.Guid!=System.Drawing.Imaging.ImageFormat.Png.Guid&&image.RawFormat.Guid!=System.Drawing.Imaging.ImageFormat.Jpeg.Guid))throw new InvalidDataException();
      }
      Finish("saved");
    }catch{Finish("download");}
  }
}
