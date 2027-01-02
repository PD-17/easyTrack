package app.easytrack.personal;
import android.*; import android.content.*; import android.net.Uri; import android.webkit.*; import android.view.*;
import org.junit.*; import org.junit.runner.RunWith; import org.robolectric.*; import org.robolectric.annotation.*; import static org.junit.Assert.*;
import java.io.*; import java.util.*;
@RunWith(RobolectricTestRunner.class) @Config(sdk = 34)
public class PhoneTest {
  static class Ask extends PermissionRequest { public Object $$robo$getData(){return null;} String[] granted; boolean denied; String host="https://appassets.androidplatform.net"; String[] what={RESOURCE_VIDEO_CAPTURE};
    public Uri getOrigin(){return Uri.parse(host);} public String[] getResources(){return what;} public void grant(String[] r){granted=r;} public void deny(){denied=true;} }
  org.robolectric.android.controller.ActivityController<MainActivity> k; MainActivity a; WebView w; 
  @Before public void up(){ k=Robolectric.buildActivity(MainActivity.class).setup(); a=k.get(); w=(WebView)((ViewGroup)a.findViewById(android.R.id.content)).getChildAt(0); }
  @Test public void camera() { WebChromeClient c=Shadows.shadowOf(w).getWebChromeClient();
    Ask q=new Ask(); c.onPermissionRequest(q); assertNull(q.granted); assertEquals(Manifest.permission.CAMERA, Shadows.shadowOf(a).getLastRequestedPermission().requestedPermissions[0]);
    a.onRequestPermissionsResult(4,new String[]{Manifest.permission.CAMERA},new int[]{0}); assertArrayEquals(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE},q.granted);
    q=new Ask(); c.onPermissionRequest(q); a.onRequestPermissionsResult(4,new String[]{Manifest.permission.CAMERA},new int[]{-1}); assertTrue(q.denied);
    Shadows.shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(Manifest.permission.CAMERA); q=new Ask(); c.onPermissionRequest(q); assertNotNull(q.granted);
    q=new Ask(); q.host="https://evil.example"; c.onPermissionRequest(q); assertTrue(q.denied); q=new Ask(); q.what=new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}; c.onPermissionRequest(q); assertTrue(q.denied); }
  @Test public void backups() throws Exception { Context x=RuntimeEnvironment.getApplication(); final int[] n={0}; Backups b=new Backups(x,new Runnable(){public void run(){synchronized(n){n[0]++;n.notifyAll();}}});
    assertTrue(b.state().contains("\"on\":false")); b.save("ignored"); Uri u=Uri.parse("content://drive/file1"); org.robolectric.shadows.ShadowContentResolver s=Shadows.shadowOf(x.getContentResolver()); final ByteArrayOutputStream o=new ByteArrayOutputStream(); s.registerOutputStream(u,o);
    b.start(u); assertEquals(1,x.getContentResolver().getPersistedUriPermissions().size()); assertTrue(b.state().contains("\"on\":true")); b.save("{\"a\":\"₹\"}"); synchronized(n){while(n[0]<1)n.wait(3000);} assertEquals("{\"a\":\"₹\"}",o.toString("UTF-8")); assertTrue(b.state(),b.state().contains("\"failed\":false")&&!b.state().contains("\"at\":0"));
    Uri bad=Uri.parse("content://drive/gone"); s.registerOutputStreamSupplier(bad,()->{throw new SecurityException("gone");}); b.start(bad); assertEquals("old place given back",1,x.getContentResolver().getPersistedUriPermissions().size()); b.save("x"); synchronized(n){while(n[0]<2)n.wait(3000);} assertTrue(b.state(),b.state().contains("\"failed\":true"));
    b.stop(); assertTrue(b.state().contains("\"on\":false")); }
  @Test public void choosing() throws Exception { java.lang.reflect.Method m=MainActivity.class.getDeclaredMethod("onActivityResult",int.class,int.class,Intent.class); m.setAccessible(true); m.invoke(a,5,-1,new Intent().setData(Uri.parse("content://drive/file2"))); assertEquals("fromPhone(\"backup-on\",\"\")",Shadows.shadowOf(w).getLastEvaluatedJavascript()); m.invoke(a,5,0,null); }
  // Statements and pictures: the right kind of file is asked for, and it reaches the page whole
  @Test public void files() throws Exception { org.robolectric.shadows.ShadowActivity s=Shadows.shadowOf(a); Object ph=Shadows.shadowOf(w).getJavascriptInterface("Phone"); java.lang.reflect.Method m=MainActivity.class.getDeclaredMethod("onActivityResult",int.class,int.class,Intent.class); m.setAccessible(true);
    byte[] bytes=new byte[200000]; new Random(1).nextBytes(bytes); Uri u=Uri.parse("content://files/one"); Shadows.shadowOf(a.getContentResolver()).registerInputStreamSupplier(u,()->new ByteArrayInputStream(bytes));
    for (String[] k : new String[][]{{"openStatement","application/pdf","statement"},{"openPicture","image/*","picture"}}) { java.lang.reflect.Method open=ph.getClass().getDeclaredMethod(k[0]); open.setAccessible(true); open.invoke(ph); Shadows.shadowOf(android.os.Looper.getMainLooper()).idle();
      org.robolectric.shadows.ShadowActivity.IntentForResult r=s.getNextStartedActivityForResult(); assertEquals(k[1],r.intent.getType()); m.invoke(a,r.requestCode,-1,new Intent().setData(u)); Shadows.shadowOf(android.os.Looper.getMainLooper()).idle();
      String js=Shadows.shadowOf(w).getLastEvaluatedJavascript(); assertTrue(js.substring(0,40),js.startsWith("fromPhone(\""+k[2]+"\"")); assertTrue(js.replace("\\/","/").contains(Base64.getEncoder().encodeToString(bytes))); } }
  void result(int r) throws Exception { java.lang.reflect.Method m=MainActivity.class.getDeclaredMethod("onActivityResult",int.class,int.class,Intent.class); m.setAccessible(true); m.invoke(a,6,r,null); }
  boolean secure(){ return (a.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_SECURE)!=0; }
  @Test public void lock() throws Exception { org.robolectric.shadows.ShadowActivity s=Shadows.shadowOf(a); org.robolectric.shadows.ShadowKeyguardManager kg=Shadows.shadowOf((android.app.KeyguardManager)a.getSystemService(Context.KEYGUARD_SERVICE));
    Object ph=Shadows.shadowOf(w).getJavascriptInterface("Phone"); java.lang.reflect.Method set=ph.getClass().getDeclaredMethod("setLock",boolean.class); set.setAccessible(true);
    set.invoke(ph,true); Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); assertNull("no screen lock: not asked",s.getNextStartedActivityForResult()); assertTrue(Shadows.shadowOf(w).getLastEvaluatedJavascript().contains("PIN"));
    kg.setIsKeyguardSecure(true); kg.setIsDeviceSecure(true); set.invoke(ph,true); Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); assertEquals(6,s.getNextStartedActivityForResult().requestCode); result(0); assertFalse(a.getSharedPreferences("lock",0).getBoolean("on",false)); assertFalse(secure());
    set.invoke(ph,true); Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); s.getNextStartedActivityForResult(); result(-1); assertTrue(a.getSharedPreferences("lock",0).getBoolean("on",false)); assertTrue(secure()); assertEquals(0,w.getVisibility());
    k.pause().stop(); org.robolectric.shadows.ShadowSystemClock.advanceBy(java.time.Duration.ofSeconds(30)); k.restart().resume(); assertEquals("a short break",0,w.getVisibility()); assertNull(s.getNextStartedActivityForResult());
    k.pause().stop(); org.robolectric.shadows.ShadowSystemClock.advanceBy(java.time.Duration.ofSeconds(61)); k.restart().resume(); assertEquals(View.INVISIBLE,w.getVisibility()); assertNotNull(s.getNextStartedActivityForResult());
    k.pause().stop(); k.restart(); result(0); k.resume(); assertEquals("refused",View.INVISIBLE,w.getVisibility()); assertNull(s.getNextStartedActivityForResult()); k.pause().stop(); k.restart().resume(); assertNotNull("asks when opened again",s.getNextStartedActivityForResult()); result(-1); assertEquals(0,w.getVisibility());
    a=Robolectric.buildActivity(MainActivity.class).setup().get(); assertEquals("locked from the start",View.INVISIBLE,((ViewGroup)a.findViewById(android.R.id.content)).getChildAt(0).getVisibility()); assertNotNull(Shadows.shadowOf(a).getNextStartedActivityForResult()); }
  // Signing in with one of the phone's Google accounts, and the keys after that
  String said(){ Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); return Shadows.shadowOf(w).getLastEvaluatedJavascript(); }
  void call(String name,Object... with) throws Exception { Object ph=Shadows.shadowOf(w).getJavascriptInterface("Phone"); for (java.lang.reflect.Method m : ph.getClass().getDeclaredMethods()) if (m.getName().equals(name)) { m.setAccessible(true); m.invoke(ph,with); } Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); }
  @Test public void google() throws Exception { android.accounts.AccountManager am=android.accounts.AccountManager.get(a); org.robolectric.shadows.ShadowAccountManager sm=Shadows.shadowOf(am); org.robolectric.shadows.ShadowActivity s=Shadows.shadowOf(a); String folder="oauth2:https://www.googleapis.com/auth/drive.appdata";
    java.lang.reflect.Method back=MainActivity.class.getDeclaredMethod("onActivityResult",int.class,int.class,Intent.class); back.setAccessible(true);
    call("googleKey",""); assertEquals("fromPhone(\"google\",\"{\\\"problem\\\":\\\"signed-out\\\"}\")",said());
    call("googleSignIn"); org.robolectric.shadows.ShadowActivity.IntentForResult r=s.getNextStartedActivityForResult(); assertEquals(9,r.requestCode); back.invoke(a,9,0,null); assertTrue(said().contains("stopped"));
    android.accounts.Account me=new android.accounts.Account("me@example.com","com.google"); sm.addAccount(me); sm.addAuthenticator("com.google"); am.setAuthToken(me,folder,"KEY1");
    back.invoke(a,9,-1,new Intent().putExtra(android.accounts.AccountManager.KEY_ACCOUNT_NAME,"me@example.com")); for(int i=0;i<20&&!said().contains("KEY1");i++) Thread.sleep(50); assertTrue(said(),said().contains("KEY1")); assertEquals("me@example.com",Log.of(a).key("google"));
    call("googleKey",""); for(int i=0;i<20&&!said().contains("KEY1");i++) Thread.sleep(50); assertTrue(said().contains("KEY1"));
    call("googleKey","KEY1"); Thread.sleep(200); assertFalse("the old key isn't given again: "+said(),said().contains("KEY1"));
    call("googleSignOut"); call("googleKey",""); assertTrue(said().contains("signed-out")); }
}
