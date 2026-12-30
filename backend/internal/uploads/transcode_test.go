package uploads

import (
 "os"
 "path/filepath"
 "strings"
 "testing"
)

func TestMediaBackfillOptIn(t *testing.T) {
 filename:=os.Getenv("KIQ_MEDIA_BACKFILL_FILE")
 root:=os.Getenv("UPLOADS_DIR")
 if filename=="" || root=="" { t.Skip("set KIQ_MEDIA_BACKFILL_FILE and UPLOADS_DIR to backfill a real video") }
 if filename!=filepath.Base(filename) || !strings.HasPrefix(filename,"vid_") {t.Fatal("unsafe filename")}
 if err:=buildMedia(root,filename);err!=nil{t.Fatal(err)}
 stem:=strings.TrimSuffix(filename,filepath.Ext(filename))
 if _,err:=os.Stat(filepath.Join(root,"videos","hls",stem,"master.m3u8"));err!=nil{t.Fatal(err)}
 createPreviewVariants(root,filename)
 for _,width:=range []string{"320","640","1280"} {
  if _,err:=os.Stat(filepath.Join(root,"images",stem+"_"+width+".webp"));err!=nil{t.Fatal(err)}
 }
}
