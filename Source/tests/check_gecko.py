"""Integration test for the launcher and desktop Gecko on Linux. Uses a disposable profile."""
import http.server
import os
from pathlib import Path
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time
from marionette_driver.marionette import Marionette

ROOT = Path(__file__).resolve().parents[1]
runtime = Path(sys.argv[1]).resolve()
assert (runtime / 'firefox').exists()

class LocalPage(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        value = self.path[1:]
        status = int(value) if value.isdigit() else 200
        self.send_response(status)
        self.send_header('Content-Type', 'text/html')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(b'<title>Test</title><p>Local page</p>')
    def log_message(self, *args):
        pass

def site():
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), LocalPage)
    threading.Thread(target=httpd.serve_forever,daemon=True).start()
    return httpd

def js(code, *args):
    return client.execute_script(code,script_args=list(args),sandbox='system')

def check(expr, *args):
    stop = time.monotonic() + 6
    while time.monotonic() < stop:
        if js('return (' + expr + ')',*args):
            return
        time.sleep(0.06)
    raise AssertionError(expr + ' // ' + str(args) + ' // ' + str(js('return [document.title, window.gBrowser.currentURI.spec]')))

shadow = 'document.querySelector("#bm-view").shadowRoot'
def click(selector):
    js(shadow+'.querySelector(arguments[0]).click()',selector)

def visit(url):
    js('window.Blatmetro.browse(arguments[0])',url)
    check('window.gBrowser.currentURI.spec===arguments[0] && !window.gBrowser.selectedBrowser.webProgress.isLoadingDocument',url)

def local_tests():
    srv = site()
    base = 'http://127.0.0.1:'+str(srv.server_port)
    check('window.gBrowser.currentURI.spec==="about:newtab"')
    logo = client.execute_async_script("""
        const done = arguments[arguments.length - 1];
        window.BM.windowIcon().then(icon => done([icon.width, icon.height]), err => done(String(err)));
    """,sandbox='system')
    assert logo == [256, 256], logo
    print("OK  native window icon image decoded at 256x256")
    check(shadow+'.querySelector("input").placeholder==="Поиск в DuckDuckGo"')
    assert js('return window.BM.url("тест + тест")')=='https://duckduckgo.com/?q=%D1%82%D0%B5%D1%81%D1%82%20%2B%20%D1%82%D0%B5%D1%81%D1%82'
    assert js('return window.BM.url("пример.рф")')=='https://xn--e1afmkfd.xn--p1ai/'
    for prefix in ['javascript:','file:','chrome:','data:']:
        assert js('return window.BM.url(arguments[0])',prefix+'//example.org').startswith('https://duckduckgo.com/?q=')
    click('.engine')
    check(shadow+'.querySelectorAll(".providers:not([hidden]) button").length===12')
    click('.providers button:nth-child(4)')
    check(shadow+'.querySelector("input").placeholder.includes("Brave")')
    check('ChromeUtils.importESModule("moz-src:///toolkit/components/search/SearchService.sys.mjs").SearchService.defaultEngine?.name.includes("Brave")')
    js(shadow+'.querySelector("input").value=arguments[0]',base+'/200')
    click('.go')
    check('window.gBrowser.currentURI.spec===arguments[0] && document.querySelector("#bm-view").hidden',base+'/200')
    js('window.BrowserCommands.openTab({})')
    check('window.gBrowser.tabs.length===2 && '+shadow+'.querySelector(".home")!==null')
    js('window.gBrowser.selectedTab=window.gBrowser.tabs[0]')
    check('document.querySelector("#bm-view").hidden')
    js('window.BM.p.setStringPref("blatmetro.home","new");window.BrowserCommands.home()')
    check(shadow+'.querySelector(".home")!==null')
    print("OK  start page, search engine, URL input, tab switching and Home")
    for code in (403,404,500,502,503):
        visit(base+'/'+str(code))
        check(shadow+'.querySelector(".error")?.innerText.includes(arguments[0])','HTTP '+str(code))
        if code==404:
            click('summary')
            check('!'+shadow+'.querySelector("details").open')
            click('.native')
            check('document.querySelector("#bm-view").hidden')
            js('window.gBrowser.reload()')
            check(shadow+'.querySelector(".error")!==null')
            identity='window.gBrowser.selectedBrowser.browsingContext.currentWindowGlobal.innerWindowId'
            previous=js("return "+identity)
            click('.actions .primary')
            check(identity+'!==arguments[0] && !window.gBrowser.selectedBrowser.webProgress.isLoadingDocument',previous)
            check(shadow+'.querySelector(".error")?.innerText.includes("HTTP 404")')
    print("OK  HTTP 403, 404, 500, 502, 503, original response and reload")
    with socket.socket() as test:
        test.bind(('127.0.0.1',0))
        visit('http://127.0.0.1:%s/' % test.getsockname()[1])
        check(shadow+'.querySelector(".error")?.innerText.includes("ERR_CONNECTION_REFUSED")')
    # A local, untrusted certificate must stay blocked. Change no certificate settings.
    with tempfile.TemporaryDirectory() as d:
        cert,key=Path(d)/'localhost.crt',Path(d)/'localhost.key'
        subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-keyout',key,'-out',cert,
                        '-days','1','-nodes','-subj','/CN=localhost'],check=True,stderr=subprocess.DEVNULL)
        tls=http.server.ThreadingHTTPServer(('127.0.0.1',0),LocalPage)
        ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(cert,key)
        tls.socket=ctx.wrap_socket(tls.socket,server_side=True)
        threading.Thread(target=tls.serve_forever,daemon=True).start()
        visit('https://127.0.0.1:%s/200'%tls.server_port)
        check('window.gBrowser.selectedBrowser.documentURI.spec.startsWith("about:certerror?")')
        check(shadow+'.querySelector(".error")?.innerText.includes("SELF_SIGNED_CERT")')
        click('.actions .outline')
        check(shadow+'.querySelector(".home")!==null')
        tls.shutdown()
    # Other variants are checked with synthetic error identifiers.
    for kind, reason, expected in [('netTimeout','','timeout'),('dnsNotFound','','dns'),('netOffline','','offline'),
       ('nssBadCert','SSL_ERROR_BAD_CERT_DOMAIN','cert'),('nssFailure2','','tls')]:
        assert js('return window.BMErrors.detect(arguments[0],false,arguments[1],false)',kind,reason)==expected
    assert js('return Object.keys(window.BMErrors.data).map(code=>window.BMErrors.render({code,uri:"https://example.org/"},()=>{},()=>{},()=>{}).querySelector("h1").textContent).length')==11
    print("OK  connection refused, TLS certificate rejection and 11 renderers")
    # Settings are a local tab. Opening them never replaces the source tab.
    count = js('return window.gBrowser.tabs.length')
    before = js('return window.gBrowser.tabContainer.selectedIndex')
    js('window.resizeTo(1366,728)')
    js('document.querySelector("#PanelUI-menu-button").click()')
    check('!!document.querySelector("#appMenu-settings-button")')
    js('document.querySelector("#appMenu-settings-button").doCommand()')
    panel='window.gBrowser.selectedBrowser.contentWindow'
    doc=panel+'?.document'
    active=doc+'.querySelector("nav [aria-current=page]")?.dataset.name'
    single='Array.from(window.gBrowser.tabs).filter(t=>!t.closing && t.linkedBrowser.currentURI.specIgnoringRef==="about:blatmetro").length===1'
    hotkey='window.dispatchEvent(new window.KeyboardEvent("keydown",{ctrlKey:true,code:"Comma",key:",",bubbles:true,cancelable:true}))'
    check('window.gBrowser.currentURI.spec==="about:blatmetro" && '+doc+'?.querySelectorAll("nav button").length===9')
    check('window.gBrowser.tabs.length===arguments[0] && '+single,count+1)
    check('!Services.wm.getMostRecentWindow("blatmetro:settings")')
    check('document.querySelector("#bm-view").hidden && '+active+'==="general"')
    check(panel+'.browsingContext.topChromeWindow===window')
    check(doc+'.title==="Настройки"')
    check(doc+'.querySelector("main").scrollHeight<='+doc+'.querySelector("main").clientHeight+1')
    check(doc+'.querySelector("aside").scrollHeight<='+doc+'.querySelector("aside").clientHeight+1')
    print("OK  in-tab menu and 1366x728 layout")
    for section in ['privacy','downloads','performance','tabs','search','about','updates','general','appearance']:
        js('const w='+panel+';w.document.querySelector("button[data-name="+arguments[0]+"]").click()',section)
        check(active+'===arguments[0] && '+doc+'.querySelectorAll(".card").length>0',section)
        check('window.gBrowser.currentURI.spec==="about:blatmetro#"+arguments[0] && '+single,section)
    js('window.gBrowser.goBack()')
    check(active+'==="general"')
    js('window.gBrowser.goForward()')
    check(active+'==="appearance"')
    js('const w='+panel+';const s=w.document.getElementById("theme");s.value="dark";s.dispatchEvent(new w.Event("change"));')
    check('document.documentElement.getAttribute("bm-theme")==="dark" && '+doc+'.documentElement.dataset.theme==="dark"')
    js(doc+'.getElementById("blatmetro.waves").click()')
    js('window.gBrowser.tabContainer.selectedIndex=arguments[0]',before)
    check(shadow+'.querySelector(".waves")?.hidden')
    js(hotkey)
    check(active+'==="appearance" && '+single)
    js(doc+'.querySelector("[data-name=privacy]").click()')
    check(active+'==="privacy"')
    js('window.gBrowser.tabContainer.selectedIndex=arguments[0]',before)
    click('.customize')
    check(active+'==="appearance" && '+single)
    js('window.gBrowser.reload()')
    check('!window.gBrowser.selectedBrowser.webProgress.isLoadingDocument && '+doc+'?.querySelector("#theme")?.value==="dark"')
    check('window.gBrowser.tabs.length===arguments[0]',count+1)
    print("OK  all nine panels, Back, Forward, theme, customize, Ctrl+Comma, reload and reuse")
    js('window.gBrowser.removeTab(window.gBrowser.selectedTab,{animate:false})')
    check('window.gBrowser.tabs.length===arguments[0]',count)
    js('window.gBrowser.tabContainer.selectedIndex=arguments[0]',before)
    check(shadow+'.querySelector(".waves")?.hidden')
    js(hotkey+';'+hotkey)
    check(active+'==="general" && '+single)
    check('window.gBrowser.tabs.length===arguments[0]',count+1)
    js(doc+'.querySelector("[data-name=about]").click()')
    check(active+'==="about" && '+doc+'.body.textContent.includes("0.2.2 Alpha")')
    js(doc+'.querySelector("button.outline").click()')
    check('window.gBrowser.currentURI.spec==="about:support"')
    js('window.gBrowser.removeTab(window.gBrowser.selectedTab,{animate:false})')
    check(active+'==="about"')
    # Navigating the former settings tab to a site must release it.
    visit(base+'/200')
    js(hotkey)
    check(active+'==="general" && '+single)
    check('window.gBrowser.tabs.length===arguments[0]',count+2)
    js('window.gBrowser.removeTab(window.gBrowser.selectedTab,{animate:false})')
    check('window.gBrowser.currentURI.spec===arguments[0]',base+'/200')
    print("OK  close, quick reopen, diagnostics, navigate away and preserve web tab")
    srv.shutdown()

with tempfile.TemporaryDirectory(prefix='blatmetro-check-') as tmp:
    root = Path(tmp)
    (root/'runtime').symlink_to(runtime,target_is_directory=True)
    subprocess.run(['go','build','-buildvcs=false','-o',root/'blatmetro','.'],check=True,cwd=ROOT)
    profile=root/'cache/Blatmetro/Gecko-02/profile'
    profile.mkdir(parents=True)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    (profile/'user.js').write_text('user_pref("marionette.port",%d);\n'%port)
    env=dict(os.environ,XDG_CACHE_HOME=str(root/'cache'),HOME=str(root),MOZ_HEADLESS='1',
             MOZ_REMOTE_ALLOW_SYSTEM_ACCESS='1',MOZ_MARIONETTE='1')
    for run in (1,2):
        proc=subprocess.Popen([root/'blatmetro'],env=env,start_new_session=True)
        try:
            client=Marionette(port=port,startup_timeout=13)
            client.start_session()
            client.set_context('chrome')
            check('!!window.Blatmetro')
            print("Gecko", js('return Services.appinfo.platformVersion'),"launch",run,flush=True)
            if run==1:
                local_tests()
            else:
                check('window.BM.provider().id==="brave" && window.BM.theme()==="dark"')
                check(shadow+'.querySelector(".waves").hidden')
                print("OK  preferences survived full restart")
            client._request_in_app_shutdown()
            proc.wait(timeout=10)
        finally:
            if proc.poll() is None:
                import signal
                os.killpg(proc.pid,signal.SIGTERM)
                proc.wait(timeout=10)
