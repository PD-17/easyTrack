package app.easytrack.personal;
import android.content.Context; import org.json.*; import org.junit.*; import org.junit.runner.RunWith; import org.robolectric.*; import org.robolectric.annotation.*; import static org.junit.Assert.*;
import java.io.*; import java.nio.file.*;
/** The database the log is kept in, with the real SQLite. */
@RunWith(RobolectricTestRunner.class) @Config(sdk = 34) @SQLiteMode(SQLiteMode.Mode.NATIVE)
public class LogTest {
  Context x; @Before public void up(){ x=RuntimeEnvironment.getApplication(); }
  static String put(String... r) throws Exception { JSONArray p=new JSONArray(); for(int i=0;i<r.length;i+=3) p.put(new JSONArray().put(r[i]).put(r[i+1]).put(r[i+2])); return new JSONObject().put("put",p).put("drop",new JSONArray()).toString(); }
  static int rows(Log l) throws Exception { return new JSONArray(l.read()).length(); }
  @Test public void keeps() throws Exception { Log l=new Log(x); assertEquals("[]",l.read());
    assertEquals("",l.write(put("entry","a","{\"text\":\"चाय ₹20 'x' \\\"y\\\"\"}","rest","goals","{}"))); assertEquals("",l.write(put("entry","a","{\"n\":2}")));
    JSONArray all=new JSONArray(new Log(x).read()); assertEquals("another opening sees it",2,all.length()); assertTrue(all.toString().contains("n\\\":2"));
    assertEquals("",l.write("{\"put\":[[\"entry\",\"b\",\"चाय ₹\"]],\"drop\":[[\"entry\",\"a\"]]}")); assertEquals(2,rows(l)); assertTrue(new JSONArray(l.read()).toString().contains("चाय ₹")); }
  @Test public void allOrNothing() throws Exception { Log l=new Log(x); l.write(put("entry","a","1")); assertTrue(l.write("{\"put\":[[\"entry\",\"b\",\"2\"],[\"entry\",\"c\"]],\"drop\":[]}").startsWith("Not saved")); assertEquals("half a change isn't kept",1,rows(l)); assertTrue(l.write("nonsense").startsWith("Not saved")); assertEquals("",l.write(put("entry","b","2"))); assertEquals(2,rows(l)); }
  @Test public void damaged() throws Exception { File f=x.getDatabasePath("easytrack.db"); f.getParentFile().mkdirs(); byte[] junk=new byte[9000]; java.util.Arrays.fill(junk,(byte)7); Files.write(f.toPath(),junk); Log l=new Log(x);
    assertTrue(l.read(),l.read().startsWith("!")); assertTrue(l.write(put("entry","a","1")).startsWith("Not saved")); assertArrayEquals("not touched",junk,Files.readAllBytes(f.toPath()));
    assertTrue(l.setAside()); assertEquals("[]",l.read()); assertEquals("",l.write(put("entry","a","1"))); assertEquals(1,rows(l)); int n=0; for(File g:f.getParentFile().listFiles()) if(g.getName().matches("damaged-\\d+\\.db")){ n++; assertArrayEquals(junk,Files.readAllBytes(g.toPath())); } assertEquals(1,n); }
  @Test public void big() throws Exception { Log l=new Log(x); String[] r=new String[30000]; String v="{\"text\":\""+new String(new char[440]).replace('\0','x')+"\"}"; for(int i=0;i<10000;i++){ r[3*i]="entry"; r[3*i+1]="e"+i; r[3*i+2]=v; } assertEquals("",l.write(put(r))); assertEquals(10000,rows(l)); }
  @Test public void key() { Log l=new Log(x); assertEquals("",l.key("gemini-key")); assertTrue(l.keepKey("gemini-key","AIza")); assertTrue(l.keepKey("session","S")); assertEquals("AIza",new Log(x).key("gemini-key")); assertEquals("S",new Log(x).key("session")); assertTrue(l.keepKey("gemini-key","")); assertEquals("",l.key("gemini-key")); assertEquals("S",l.key("session")); }
  @Test public void bridge() throws Exception { MainActivity a=Robolectric.buildActivity(MainActivity.class).setup().get(); Object ph=Shadows.shadowOf((android.webkit.WebView)((android.view.ViewGroup)a.findViewById(android.R.id.content)).getChildAt(0)).getJavascriptInterface("Phone");
    for(Object[] m:new Object[][]{{"logRead",String.class},{"logWrite",String.class,String.class},{"logSetAside",boolean.class},{"geminiKey",String.class},{"keepGeminiKey",boolean.class,String.class}}) { java.lang.reflect.Method f=m.length>2?ph.getClass().getDeclaredMethod((String)m[0],(Class<?>)m[2]):ph.getClass().getDeclaredMethod((String)m[0]); assertEquals(m[1],f.getReturnType()); assertNotNull(f.getAnnotation(android.webkit.JavascriptInterface.class)); } }
}
