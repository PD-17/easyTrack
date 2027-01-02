package app.easytrack.personal;
import android.app.*; import android.appwidget.*; import android.content.*; import android.graphics.*; import android.os.*; import android.view.*; import android.widget.*;
import org.junit.*; import org.junit.runner.RunWith; import org.robolectric.*; import org.robolectric.annotation.*; import static org.junit.Assert.*;
import java.io.*; import java.text.*; import java.util.*;
@RunWith(RobolectricTestRunner.class) @Config(sdk = 34, qualifiers = "w412dp-h900dp-xhdpi") @GraphicsMode(GraphicsMode.Mode.NATIVE)
public class WidgetTest {
  Context c; long now;
  @Before public void up() throws Exception { TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kolkata")); c = RuntimeEnvironment.getApplication(); now = new SimpleDateFormat("yyyy-MM-dd HH:mm").parse("2027-01-01 13:40").getTime(); }
  static String data(Object budget, Object goal, double paid, double kcal) { return "{\"paid\":{\"2026-12-26\":265,\"2026-12-27\":245,\"2026-12-28\":195,\"2026-12-29\":145,\"2026-12-30\":245,\"2026-12-31\":315,\"2027-01-01\":"+paid+"},\"budget\":"+budget+",\"kcal\":{\"2026-12-26\":1240,\"2026-12-27\":980,\"2026-12-28\":1610,\"2026-12-29\":1455,\"2026-12-30\":1900,\"2026-12-31\":1720,\"2027-01-01\":"+kcal+"},\"protein\":{\"2027-01-01\":17.6},\"goal\":"+goal+"}"; }
  View v(String d, boolean money, long at, int w, int h) { FrameLayout f = new FrameLayout(c); View v = Widget.views(c, d, money, at, w, h, h).apply(c, f); float p = c.getResources().getDisplayMetrics().density;
    v.measure(View.MeasureSpec.makeMeasureSpec((int)(w*p), View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec((int)(h*p), View.MeasureSpec.EXACTLY)); v.layout(0,0,v.getMeasuredWidth(),v.getMeasuredHeight()); return v; }
  Bitmap pic(View v) { Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888); v.draw(new Canvas(b)); return b; }
  void save(String n, View v) throws Exception { try (OutputStream o = new FileOutputStream("out/"+n+".png")) { pic(v).compress(Bitmap.CompressFormat.PNG, 100, o); } }
  static String t(View v, int id) { return ((TextView) v.findViewById(id)).getText().toString(); }
  static boolean fits(View v, int id) { TextView x = v.findViewById(id); return x.getPaint().measureText(x.getText().toString()) <= x.getWidth() + 0.5; }
  @Test public void looks() throws Exception {
    new File("out").mkdirs();
    Object[][] sets = {{"goal", data(6000,2000,145,619)}, {"over", data(1000,2000,1320,2310)}, {"none", data(null,null,145,619)}, {"big", data(200000,20000,123456,12345)}, {"first", ""}, {"off", "{\"paid\":null,\"kcal\":null}"}};
    for (Object[] s : sets) for (boolean m : new boolean[]{true,false}) for (int[] z : new int[][]{{165,176},{346,176},{110,110},{300,110},{165,300}}) {
      View v = v((String) s[1], m, now, z[0], z[1]); String n = s[0]+"-"+(m?"money":"calories")+"-"+z[0]+"x"+z[1]; save(n, v);
      View note = v.findViewById(R.id.note), num = v.findViewById(R.id.number), sp = v.findViewById(R.id.speak);
      System.out.println((fits(v,R.id.number)&&num.getTop()>=((View)sp.getParent()).getBottom()&&((View)note.getParent()).getHeight()>=note.getBottom()?"ok ":"BAD ")+n+" | "+t(v,R.id.number)+" | "+t(v,R.id.note)+" | fits "+fits(v,R.id.number)+" "+fits(v,R.id.note)+" | bottom "+(((View)note.getParent()).getHeight()-Math.max(note.getBottom(), Math.max(v.findViewById(R.id.used).getVisibility()==0?v.findViewById(R.id.used).getBottom():0, v.findViewById(R.id.over).getVisibility()==0?v.findViewById(R.id.over).getBottom():0)))+" gap "+(num.getTop()-((View)sp.getParent()).getBottom()));
    }
  }
  @Test public void sums() throws Exception {
    String d = data(6000,2000,145,619); View v = v(d,true,now,165,176);
    assertEquals("₹145", t(v,R.id.number)); assertEquals("₹5,855 left in January", t(v,R.id.note)); assertEquals(24, ((ProgressBar)v.findViewById(R.id.used)).getProgress());
    long dec = now - 86400000L; v = v(d,true,dec,165,176); assertEquals("₹315", t(v,R.id.number)); assertEquals("₹4,590 left in December", t(v,R.id.note));
    long tomorrow = now + 86400000L; v = v(d,true,tomorrow,165,176); assertEquals("₹0", t(v,R.id.number)); assertEquals("₹5,855 left in January", t(v,R.id.note));
    v = v(d,false,tomorrow,165,176); assertEquals("0", t(v,R.id.number)); assertEquals("2,000 left", t(v,R.id.note));
    v = v(data(6000,2000,145,2310),false,now,165,176); assertEquals("310 over", t(v,R.id.note)); assertEquals(View.VISIBLE, v.findViewById(R.id.over).getVisibility()); assertEquals(View.GONE, v.findViewById(R.id.used).getVisibility());
    v = v(data(null,null,145,619),false,now,346,176); assertEquals("₹1,23,456", t(v(data(null,null,123456,1),true,now,165,176),R.id.number)); assertEquals("18 g protein", t(v,R.id.note)); assertEquals(View.VISIBLE, v.findViewById(R.id.chart).getVisibility());
  }
  @Test public void taps() throws Exception {
    Application a = RuntimeEnvironment.getApplication();
    for (boolean m : new boolean[]{true,false}) { View v = v(data(6000,2000,145,619),m,now,165,176);
      v.findViewById(R.id.speak).performClick(); Intent i = Shadows.shadowOf(a).getNextStartedActivity(); assertEquals("speak", i.getStringExtra("open")); assertEquals(MainActivity.class.getName(), i.getComponent().getClassName());
      v.performClick(); i = Shadows.shadowOf(a).getNextStartedActivity(); assertEquals(m ? "money" : "food", i.getStringExtra("open")); }
  }
  @Test public void provider() throws Exception {
    AppWidgetManager g = AppWidgetManager.getInstance(c); int id = Shadows.shadowOf(g).createWidget(Widget.Money.class, R.layout.widget);
    assertEquals("Open easyTrack once", t(Shadows.shadowOf(g).getViewFor(id), R.id.note));
    Widget.keep(c, data(6000,2000,145,619).replace("2027-01-01", new SimpleDateFormat("yyyy-MM-dd").format(new Date(System.currentTimeMillis() - 4 * 3600000L))));
    assertEquals("₹145", t(Shadows.shadowOf(g).getViewFor(id), R.id.number));
  }
  @Test public void font() throws Exception {
    MainActivity a = Robolectric.buildActivity(MainActivity.class).setup().get(); android.webkit.WebView w = (android.webkit.WebView) ((ViewGroup) a.findViewById(android.R.id.content)).getChildAt(0);
    for (String f : new String[] {"anek.woff2","anek-more.woff2"}) {
      android.webkit.WebResourceResponse r = Shadows.shadowOf(w).getWebViewClient().shouldInterceptRequest(w, (android.webkit.WebResourceRequest) java.lang.reflect.Proxy.newProxyInstance(getClass().getClassLoader(), new Class[] {android.webkit.WebResourceRequest.class}, (p, m, x) -> m.getName().equals("getUrl") ? android.net.Uri.parse("https://appassets.androidplatform.net/" + f) : m.getReturnType() == boolean.class ? (Object) false : null));
      assertEquals("font/woff2", r.getMimeType()); byte[] four = new byte[4]; r.getData().read(four); assertEquals("wOF2", new String(four));
    }
  }
  @Test public void activity() throws Exception {
    Intent speak = new Intent(c, MainActivity.class).putExtra("open","speak");
    org.robolectric.android.controller.ActivityController<MainActivity> k = Robolectric.buildActivity(MainActivity.class, speak).setup(); MainActivity a = k.get();
    android.webkit.WebView w = (android.webkit.WebView) ((ViewGroup) a.findViewById(android.R.id.content)).getChildAt(0); org.robolectric.shadows.ShadowWebView s = Shadows.shadowOf(w);
    assertNull("waits for the page", s.getLastEvaluatedJavascript()); s.getWebViewClient().onPageFinished(w,"x"); assertEquals("fromPhone(\"open\",\"speak\")", s.getLastEvaluatedJavascript());
    k.pause(); k.newIntent(new Intent(c, MainActivity.class).putExtra("open","food")); assertEquals("waits until it's on screen","fromPhone(\"open\",\"speak\")", s.getLastEvaluatedJavascript()); k.resume(); assertEquals("fromPhone(\"open\",\"food\")", s.getLastEvaluatedJavascript());
    w.evaluateJavascript("x",null); k.pause().resume(); assertEquals("only once","x", s.getLastEvaluatedJavascript());
    k = Robolectric.buildActivity(MainActivity.class, new Intent(speak).addFlags(Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY)).setup(); w = (android.webkit.WebView) ((ViewGroup) k.get().findViewById(android.R.id.content)).getChildAt(0); Shadows.shadowOf(w).getWebViewClient().onPageFinished(w,"x"); assertNull("recents don't listen", Shadows.shadowOf(w).getLastEvaluatedJavascript());
  }
}
