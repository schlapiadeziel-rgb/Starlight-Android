package org.starlight.free;

import android.app.Activity;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.Manifest;
import android.os.Bundle;
import android.content.res.Configuration;
import android.content.pm.PackageManager;
import android.hardware.*;
import android.location.*;
import android.webkit.*;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.content.Intent;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONObject;

public class MainActivity extends Activity implements SensorEventListener, LocationListener {
    private WebView web;
    private SkyCamera skyCamera;
    private UpdateManager updater;
    private WeatherManager weather;
    private IssManager iss;
    private boolean cameraWanted=false, resumed=false;
    private String pendingExport;
    private JSONObject pendingReminder;
    private int reminderToken;
    private final float[] screenMatrix=new float[9];
    private SensorManager sensors;
    private LocationManager locations;
    private boolean tracking=false, ready=false;
    private long lastFrame=0;
    private int lastSensorAccuracy=-1;
    private float declination=0;
    private final float[] matrix=new float[9];

    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(0xff070d19);
        getWindow().setNavigationBarColor(0xff070d19);
        sensors=(SensorManager)getSystemService(SENSOR_SERVICE);
        locations=(LocationManager)getSystemService(LOCATION_SERVICE);
        updater=new UpdateManager(this,this::js);
        weather=new WeatherManager(this::js);
        iss=new IssManager(this::js);
        ReminderManager.restore(this);
        web=new WebView(this);
        web.setBackgroundColor(android.graphics.Color.TRANSPARENT);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(),"NativeSky");
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if("https".equals(r.getUrl().getScheme()) && "app.starlight.local".equals(r.getUrl().getHost())) {
                    String path=r.getUrl().getPath();
                    if(path==null || path.contains("..")) return new WebResourceResponse("text/plain","UTF-8",null);
                    if(path.equals("/")) path="/index.html";
                    String mime=path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":
                        path.endsWith(".jpg")||path.endsWith(".jpeg")?"image/jpeg":path.endsWith(".webp")?"image/webp":
                        path.endsWith(".png")?"image/png":path.endsWith(".txt")?"text/plain":"text/html";
                    try {return new WebResourceResponse(mime,"UTF-8",getAssets().open(path.substring(1)));}catch(Exception e){return new WebResourceResponse("text/plain","UTF-8",null);}
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {return true;}
            @Override public void onPageFinished(WebView v,String url){ready=true;js("nativeReady()");openReminderIntent();}
        });
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(0xff070d19);
        FrameLayout content=new FrameLayout(this);
        FrameLayout preview=new FrameLayout(this);
        root.addView(content,new FrameLayout.LayoutParams(-1,-1));
        content.addView(preview,new FrameLayout.LayoutParams(-1,-1));
        content.addView(web,new FrameLayout.LayoutParams(-1,-1));
        skyCamera=new SkyCamera(this,preview,new SkyCamera.Listener(){
            public void ready(double fov,int source){js(String.format(Locale.US,"nativeCameraReady(%.5f,%d)",fov,source));}
            public void failed(){cameraWanted=false;js("nativeCameraStopped(\"摄像头不可用或被占用，请关闭其他相机应用后重试\")");}
        });
        setContentView(root);
        root.setOnApplyWindowInsetsListener((v,insets)->{v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets.consumeSystemWindowInsets();});
        web.loadUrl("https://app.starlight.local/");
    }
    private void js(String code){runOnUiThread(()->{if(ready) web.evaluateJavascript(code,null);});}
    private void reminderResult(int token,boolean ok,String message){js("nativeReminderResult("+token+","+ok+","+JSONObject.quote(message)+")");}
    private void saveReminder(JSONObject record,int token){try{ReminderManager.add(this,record);reminderResult(token,true,"提醒已保存，系统可能延后通知");}catch(IllegalArgumentException|IllegalStateException e){reminderResult(token,false,e.getMessage());}catch(Exception e){reminderResult(token,false,"提醒保存失败，请重试");}}
    private void openReminderIntent(){if(!ready||!getIntent().hasExtra("reminder_id"))return;int id=getIntent().getIntExtra("reminder_id",-1);getIntent().removeExtra("reminder_id");JSONObject j=ReminderManager.find(this,id);if(j!=null)js("nativeOpenReminder("+JSONObject.quote(j.toString())+")");else js("toast('这条提醒已删除')");}
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);openReminderIntent();}
    private TextToSpeech guideEngine;
    private String pendingGuide;
    private boolean guideReady;
    private int guideGeneration;
    private void stopGuideAudio(){
        pendingGuide=null;
        if(guideEngine!=null&&guideReady)guideEngine.stop();
    }
    private void releaseGuide(){
        guideGeneration++;pendingGuide=null;guideReady=false;
        if(guideEngine!=null){guideEngine.shutdown();guideEngine=null;}
    }
    private void playGuide(){
        String utterance=pendingGuide;pendingGuide=null;
        if(!resumed||utterance==null)return;
        if(guideEngine.speak(utterance,TextToSpeech.QUEUE_FLUSH,null,"sky-guide")==TextToSpeech.ERROR)
            js("toast('朗读失败，请检查系统语音设置')");
    }
    private void startGuide(String value){
        if(!resumed||value==null||value.isEmpty()||value.length()>1500)return;
        pendingGuide=value;
        if(guideReady){playGuide();return;}
        if(guideEngine!=null)return;
        final int generation=++guideGeneration;
        guideEngine=new TextToSpeech(this,status->web.post(()->{
            if(generation!=guideGeneration||guideEngine==null)return;
            Voice best=null;
            if(status==TextToSpeech.SUCCESS&&guideEngine.getVoices()!=null){
                for(Voice v:guideEngine.getVoices()){
                    if(!"zh".equals(v.getLocale().getLanguage())||v.isNetworkConnectionRequired()
                        ||(v.getFeatures()!=null&&v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)))continue;
                    if(best==null||(!"CN".equals(best.getLocale().getCountry())&&"CN".equals(v.getLocale().getCountry())))best=v;
                }
            }
            if(best==null||guideEngine.setVoice(best)!=TextToSpeech.SUCCESS){
                boolean requested=pendingGuide!=null&&resumed;releaseGuide();
                if(requested)js("toast('请先在系统语音设置中安装离线中文语音')");
                return;
            }
            guideReady=true;playGuide();
        }));
    }
    public class Bridge {
        @JavascriptInterface public void speakGuide(String text){runOnUiThread(()->startGuide(text));}
        @JavascriptInterface public void stopGuide(){runOnUiThread(()->stopGuideAudio());}
        @JavascriptInterface public void track(boolean enabled){runOnUiThread(()->{
            tracking=enabled; lastFrame=0; sensors.unregisterListener(MainActivity.this);
            if(enabled){
                js("nativeTrackingStarted()");
                Sensor s=sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
                if(s==null){tracking=false;js("nativeUnavailable()");return;}
                if(!sensors.registerListener(MainActivity.this,s,SensorManager.SENSOR_DELAY_GAME)){tracking=false;js("nativeUnavailable()");return;}
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });}
        @JavascriptInterface public void camera(boolean enabled){runOnUiThread(()->{
            cameraWanted=enabled;
            if(!enabled){skyCamera.stop();return;}
            if(sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)==null){cameraWanted=false;js("nativeCameraStopped(\"此设备缺少方向传感器，仍可使用离线星图\")");return;}
            if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)
                requestPermissions(new String[]{Manifest.permission.CAMERA},6);
            else if(resumed)skyCamera.start();
        });}
        @JavascriptInterface public void shareObservation(String text){runOnUiThread(()->{
            if(text==null||text.isEmpty()||text.length()>1024)return;
            Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text);
            try{startActivity(Intent.createChooser(send,"分享观测信息"));}catch(android.content.ActivityNotFoundException e){js("toast('没有可用的分享应用')");}
        });}
        @JavascriptInterface public void exportNotes(String data){runOnUiThread(()->{
            if(data==null||data.getBytes(StandardCharsets.UTF_8).length>2000000){js("toast('备份过大，无法导出')");return;}
            pendingExport=data;
            Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE,"Starlight-observations.json");
            try{startActivityForResult(intent,7);}catch(Exception e){pendingExport=null;js("toast('系统文件选择器不可用')");}
        });}
        @JavascriptInterface public void importNotes(){runOnUiThread(()->{
            Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try{startActivityForResult(intent,8);}catch(Exception e){js("toast('系统文件选择器不可用')");}
        });}
        @JavascriptInterface public void locate(){runOnUiThread(()->{
            if(checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)!=PackageManager.PERMISSION_GRANTED)
                requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},5);
            else startLocation();
        });}
        @JavascriptInterface public void stopLocation(){runOnUiThread(()->locations.removeUpdates(MainActivity.this));}
        @JavascriptInterface public void checkUpdate(){updater.check();}
        @JavascriptInterface public void downloadUpdate(){updater.download();}
        @JavascriptInterface public void installUpdate(){runOnUiThread(()->updater.install());}
        @JavascriptInterface public boolean hasVerifiedUpdate(){return updater.hasVerifiedUpdate();}
        @JavascriptInterface public void fetchWeather(double lat,double lon){weather.fetch(lat,lon);}
        @JavascriptInterface public void fetchIss(){iss.fetch();}
        @JavascriptInterface public String getReminders(){return ReminderManager.snapshot(MainActivity.this);}
        @JavascriptInterface public void scheduleReminder(String data,int token){runOnUiThread(()->{if(pendingReminder!=null){reminderResult(token,false,"请先完成通知授权");return;}try{
            JSONObject j=ReminderManager.validate(data);ReminderPolicy.future(j.getLong("time"),j.getInt("lead"),System.currentTimeMillis());
            if(android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){pendingReminder=j;reminderToken=token;requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},9);}else saveReminder(j,token);
        }catch(Exception e){pendingReminder=null;reminderResult(token,false,e instanceof IllegalArgumentException?e.getMessage():"提醒资料或系统授权无效");}});}
        @JavascriptInterface public void cancelReminder(int id){runOnUiThread(()->{try{ReminderManager.remove(MainActivity.this,id);js("nativeRemindersChanged();toast('提醒已删除')");}catch(Exception e){js("toast('删除失败，请重试')");}});}
        @JavascriptInterface public void openReminderSettings(){runOnUiThread(()->{try{ReminderManager.channel(MainActivity.this);startActivity(new Intent(android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName()).putExtra(android.provider.Settings.EXTRA_CHANNEL_ID,ReminderManager.CHANNEL));}catch(Exception e){js("toast('请在系统设置中打开星野的通知')");}});}
        @JavascriptInterface public void setCoordinates(double lat,double lon){
            if(Double.isNaN(lat)||Double.isNaN(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;
            declination=new GeomagneticField((float)lat,(float)lon,0,System.currentTimeMillis()).getDeclination();
        }
    }
    private void startLocation(){
        try{
            boolean any=false;
            for(String provider:locations.getProviders(true)){
                if(!provider.equals(LocationManager.GPS_PROVIDER)&&!provider.equals(LocationManager.NETWORK_PROVIDER))continue;
                // Approximate location grants coarse access but not the GPS provider.
                if(provider.equals(LocationManager.GPS_PROVIDER) && checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED)continue;
                Location last=locations.getLastKnownLocation(provider);
                if(last!=null && System.currentTimeMillis()-last.getTime()<3600000)onLocationChanged(last);
                locations.requestLocationUpdates(provider,10000,100,this);any=true;
            }
            if(!any)js("nativeLocationError('请开启系统定位')");
        }catch(SecurityException e){js("nativeLocationError('未获定位权限')");}
    }
    @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){
        super.onRequestPermissionsResult(r,p,g);
        if(r==9){JSONObject j=pendingReminder;int token=reminderToken;pendingReminder=null;if(j!=null){if(g.length>0&&g[0]==PackageManager.PERMISSION_GRANTED)saveReminder(j,token);else reminderResult(token,false,"通知未授权，没有创建提醒；可在系统通知设置中开启");}}
        else if(r==6){
            if(g.length>0&&g[0]==PackageManager.PERMISSION_GRANTED&&cameraWanted){if(resumed)skyCamera.start();}
            else{cameraWanted=false;js("nativeCameraStopped(\"未获得相机权限，可继续使用离线星图\")");}
        }else if(r==5){
            if(g.length>0&&g[0]==PackageManager.PERMISSION_GRANTED)startLocation();
            else js("nativeLocationError('未获定位权限')");
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request!=7&&request!=8)return;
        if(result!=RESULT_OK||data==null||data.getData()==null){if(request==7)pendingExport=null;js("toast('已取消文件操作')");return;}
        if(request==7){
            if(pendingExport==null){js("toast('导出已中断，请重试')");return;}
            try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
                if(out==null)throw new IOException();out.write(pendingExport.getBytes(StandardCharsets.UTF_8));js("toast('观测备份已保存')");
            }catch(Exception e){js("toast('保存失败，请选择其他位置')");}finally{pendingExport=null;}
        }else{
            try(InputStream in=getContentResolver().openInputStream(data.getData());ByteArrayOutputStream out=new ByteArrayOutputStream()){
                if(in==null)throw new IOException();byte[] buf=new byte[8192];int count;
                while((count=in.read(buf))!=-1){if(out.size()+count>2000000)throw new IOException();out.write(buf,0,count);}
                js("nativeImportNotes("+org.json.JSONObject.quote(new String(out.toByteArray(),StandardCharsets.UTF_8))+")");
            }catch(Exception e){js("toast('无法读取备份：文件应小于 2 MB')");}
        }
    }
    @Override public void onLocationChanged(Location l){
        declination=new GeomagneticField((float)l.getLatitude(),(float)l.getLongitude(),(float)l.getAltitude(),System.currentTimeMillis()).getDeclination();
        js(String.format(Locale.US,"nativeLocation(%.7f,%.7f)",l.getLatitude(),l.getLongitude()));
    }
    @Override public void onSensorChanged(SensorEvent e){
        if(!tracking || !ready || e.timestamp-lastFrame<33000000)return;
        lastFrame=e.timestamp;
        SensorManager.getRotationMatrixFromVector(matrix,e.values);
        int rotation=getWindowManager().getDefaultDisplay().getRotation();
        int x=SensorManager.AXIS_X,y=SensorManager.AXIS_Y;
        if(rotation==android.view.Surface.ROTATION_90){x=SensorManager.AXIS_Y;y=SensorManager.AXIS_MINUS_X;}
        else if(rotation==android.view.Surface.ROTATION_180){x=SensorManager.AXIS_MINUS_X;y=SensorManager.AXIS_MINUS_Y;}
        else if(rotation==android.view.Surface.ROTATION_270){x=SensorManager.AXIS_MINUS_Y;y=SensorManager.AXIS_X;}
        if(!SensorManager.remapCoordinateSystem(matrix,x,y,screenMatrix))return;
        // Send screen axes directly: avoid Euler-angle singularities at the zenith.
        js(String.format(Locale.US,"nativePose([%.8f,%.8f,%.8f,%.8f,%.8f,%.8f,%.8f,%.8f,%.8f],%.6f)",
            screenMatrix[0],screenMatrix[1],screenMatrix[2],screenMatrix[3],screenMatrix[4],screenMatrix[5],
            screenMatrix[6],screenMatrix[7],screenMatrix[8],declination));
        if(e.accuracy!=lastSensorAccuracy){lastSensorAccuracy=e.accuracy;js("nativeSensorAccuracy("+e.accuracy+")");}
    }
    @Override public void onAccuracyChanged(Sensor s,int accuracy){lastSensorAccuracy=accuracy;js("nativeSensorAccuracy("+accuracy+")");}
    @Override public void onProviderEnabled(String p){}
    @Override public void onProviderDisabled(String p){}
    @Override public void onStatusChanged(String p,int s,Bundle b){}
    @Override protected void onPause(){super.onPause();resumed=false;stopGuideAudio();skyCamera.stop();sensors.unregisterListener(this);locations.removeUpdates(this);js("nativeAppPaused()");web.onPause();web.pauseTimers();}
    @Override public void onConfigurationChanged(Configuration configuration){
        super.onConfigurationChanged(configuration);
        // The WebView keeps the selected target and time; its resize event updates Canvas.
        // The camera preview rotation/FOV needs to be measured again after display rotation.
        if(cameraWanted && resumed && checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED){
            skyCamera.stop();
            skyCamera.start();
        }
    }
    @Override protected void onResume(){super.onResume();resumed=true;if(cameraWanted&&checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)skyCamera.start();if(web!=null){web.onResume();web.resumeTimers();js("nativeAppResumed()");js("nativeRemindersChanged()");}if(tracking)new Bridge().track(true);}
    @Override protected void onDestroy(){releaseGuide();skyCamera.stop();sensors.unregisterListener(this);locations.removeUpdates(this);web.destroy();super.onDestroy();}
}
