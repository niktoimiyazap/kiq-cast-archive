package uploads

import (
 "context"
 "fmt"
 "log"
 "os"
 "os/exec"
 "path/filepath"
 "strconv"
 "strings"
 "sync"
 "time"
)

// Limit FFmpeg pressure on the 2GB dev server to a single background worker.
// Original files remain playable even when processing fails.
var encodeSlots = make(chan struct{}, 1)
var encodeInFlight sync.Map

func processMediaAsync(root, filename string) {
 if _, loaded := encodeInFlight.LoadOrStore(filename, true); loaded { return }
 go func() {
  defer encodeInFlight.Delete(filename)
  encodeSlots <- struct{}{}
  defer func(){ <-encodeSlots }()
  if err := buildMedia(root, filename); err != nil { log.Printf("media pipeline %s: %v",filename,err) }
 }()
}

func buildMedia(root, filename string) error {
 if filename != filepath.Base(filename) || !strings.HasPrefix(filename, "vid_") { return fmt.Errorf("invalid media path") }
 input := filepath.Join(root,"videos",filename)
 stem := strings.TrimSuffix(filename,filepath.Ext(filename))
 hlsDir := filepath.Join(root,"videos","hls",stem)
 if _,err:=os.Stat(filepath.Join(hlsDir,"master.m3u8"));err==nil{return nil}
 info,err:=os.Stat(input);if err!=nil || !info.Mode().IsRegular(){return fmt.Errorf("source unavailable")}
 ctx,cancel:=context.WithTimeout(context.Background(), 12*time.Hour);defer cancel()
 probe:=exec.CommandContext(ctx,"ffprobe","-v","error","-select_streams","v:0","-show_entries","stream=width,height","-of","csv=p=0:s=x",input)
 out,err:=probe.Output();if err!=nil{return fmt.Errorf("probe: %w",err)}
 dimensions:=strings.Split(strings.TrimSpace(string(out)),"x")
 if len(dimensions)!=2{return fmt.Errorf("invalid video dimensions")}
 width,err:=strconv.Atoi(dimensions[0]);if err!=nil{return err}
 height,err:=strconv.Atoi(dimensions[1]);if err!=nil{return err}
 levels:=[]struct{height int;bitrate string; maxrate string;buf string;audio string}{
  {360,"650k","850k","1300k","80k"},
  {720,"1800k","2300k","3600k","96k"},
  {1080,"3500k","4400k","7000k","128k"},
 }
 tmp:=hlsDir+".working"
 os.RemoveAll(tmp)
 if err:=os.MkdirAll(tmp,0755);err!=nil{return err}
 defer os.RemoveAll(tmp)
 var manifests []string
 for _,v:=range levels {
  if height < v.height {continue}
  dir:=filepath.Join(tmp,fmt.Sprintf("%dp",v.height))
  if err:=os.MkdirAll(dir,0755);err!=nil{return err}
  args:=[]string{"-nostdin","-hide_banner","-loglevel","error","-y","-i",input,"-map","0:v:0","-map","0:a:0?","-vf",fmt.Sprintf("scale=-2:%d:flags=bicubic",v.height),
   "-c:v","libx264","-preset","veryfast","-crf","24","-pix_fmt","yuv420p","-profile:v","high","-b:v",v.bitrate,"-maxrate",v.maxrate,"-bufsize",v.buf,
   "-g","120","-keyint_min","120","-sc_threshold","0","-c:a","aac","-b:a",v.audio,"-ac","2",
   "-f","hls","-hls_time","4","-hls_playlist_type","vod","-hls_flags","independent_segments",
   "-hls_segment_filename",filepath.Join(dir,"seg_%05d.ts"),filepath.Join(dir,"index.m3u8")}
  if o,err:=exec.CommandContext(ctx,"ffmpeg",args...).CombinedOutput();err!=nil{return fmt.Errorf("encode %dp: %w %s",v.height,err,string(o))}
  manifests=append(manifests,fmt.Sprintf("#EXT-X-STREAM-INF:BANDWIDTH=%s,RESOLUTION=%dx%d,NAME=\"%dp\"\n%dp/index.m3u8\n",hlsBandwidth(v.bitrate,v.audio),((width*v.height/height+1)/2)*2,v.height,v.height,v.height))
 }
 if len(manifests)==0 {return fmt.Errorf("source below 360p")}
 master:="#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-INDEPENDENT-SEGMENTS\n"+strings.Join(manifests,"")
 if err:=os.WriteFile(filepath.Join(tmp,"master.m3u8"),[]byte(master),0644);err!=nil{return err}
 if err:=os.MkdirAll(filepath.Dir(hlsDir),0755);err!=nil{return err}
 return os.Rename(tmp,hlsDir)
}

func hlsBandwidth(video,audio string) string {
 v,_:=strconv.Atoi(strings.TrimSuffix(video,"k"))
 a,_:=strconv.Atoi(strings.TrimSuffix(audio,"k"))
 return strconv.Itoa((v+a)*1150)
}

// createPreviewVariants stores three lightweight preview sizes; the existing JPEG
// stays as a universally compatible fallback.
func createPreviewVariants(root,filename string) {
 source:=filepath.Join(root,"videos",filename)
 stem:=strings.TrimSuffix(filename,filepath.Ext(filename))
 for _,width:=range []int{320,640,1280}{
  dest:=filepath.Join(root,"images",fmt.Sprintf("%s_%d.webp",stem,width))
  ctx,cancel:=context.WithTimeout(context.Background(),20*time.Second)
  cmd:=exec.CommandContext(ctx,"ffmpeg","-nostdin","-hide_banner","-loglevel","error","-y","-ss","1","-i",source,"-frames:v","1","-vf",fmt.Sprintf("scale='min(%d,iw)':-2",width),"-c:v","libwebp","-quality","76",dest)
  if err:=cmd.Run();err!=nil{os.Remove(dest)}
  cancel()
 }
}
