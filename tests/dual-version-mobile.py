"""Mobile Chromium smoke test for all four tabs, exact V1 fixture, version state,
and actual native PNG download. Local HTML (standalone, no network)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import tempfile
import os
import math

html = Path(__file__).resolve().parents[1] / "index.html"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width":393,"height":852},is_mobile=True,has_touch=True,device_scale_factor=2.75,accept_downloads=True,user_agent="Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(html.as_uri())
    page.wait_for_function("state().result !== null && !state().error", timeout=120000)
    assert page.evaluate("version()") == "1"
    assert page.locator("button").filter(has_text="Опорный спектр").count() == 0
    assert page.locator(".source-panel input[data-channel]").count() > 0
    assert "источник Radion из V2.5" in page.locator(".version-picker").inner_text()
    def tab(name):
        page.locator(".source-panel > .tabs").get_by_role("button",name=name,exact=True).click()
        if name != "Aliot":
            page.wait_for_function("state().result !== null && !state().error",timeout=120000)
    def select(version, wait=True):
        page.locator(".version-picker").get_by_role("button",name=version,exact=True).click()
        if wait and page.evaluate("src") != 0:
            page.wait_for_function("state().result !== null && !state().error",timeout=120000)
    def png():
        page.get_by_role("button",name="Сохранить PNG").click()
        assert page.locator("#pngPreview").is_visible()
        page.wait_for_function("document.querySelector('#pngImage').naturalWidth > 0")
        assert page.locator("#pngOpen").get_attribute("href").startswith("blob:")
        with page.expect_download(timeout=15000) as dl:
            page.get_by_role("link", name="Скачать PNG").click()
        d=dl.value
        assert page.evaluate("versionLabel()") in d.suggested_filename
        with tempfile.TemporaryDirectory() as tmp:
            file=Path(tmp)/"card.png";d.save_as(file)
            assert file.read_bytes()[:8]==b"\x89PNG\r\n\x1a\n"
            with Image.open(file) as im:
                assert im.width==1800 and im.height>1800
                im.verify()
        page.get_by_role("button",name="Закрыть").click()
        assert page.locator("#pngPreview").is_hidden()
    print("PASS initial Radion V1 manual and explicit adapted label",flush=True)
    # Source tab switching should work with its own model toggle.
    tab("Orphek")
    expected=[7,37,62,98,45,38,11,44,81,32,33,17,1]
    old=page.evaluate("state().result")
    assert old["levels"] == expected,old["levels"]
    assert abs(old["modelW"]-61.361300399)<.01,old["modelW"]
    assert page.evaluate("state().source")==[35,55,75,90,65,40,0,0]
    assert [page.locator(".source-panel input[data-channel]").nth(i).get_attribute("aria-label") for i in range(6)]==["CH"+str(i+1) for i in range(6)]
    assert page.evaluate("shapeComparison()") and page.evaluate("displayAxis(graphData())")==2
    assert "Доля энергии" in page.locator("#axisNote").inner_text()
    png()
    print("PASS Orphek historical default exact, V1 detailed graph, mobile PNG",flush=True)
    select("V2.5")
    new=page.evaluate("state().result")
    assert new["levels"]!=expected
    assert page.evaluate("state().source")==[35,55,75,90,65,40,0,0]
    assert not page.evaluate("shapeComparison()")
    assert new["modelW"]<=98 and new["tableW"]<=98
    png()
    # Back-to-back selects before new calculations return. Retain source controls.
    select("V1",False);select("V2.5",False);select("V1",False)
    page.wait_for_function("state().result !== null && !state().error && !inFlight",timeout=120000)
    assert page.evaluate("state().result.levels")==expected
    print("PASS V2.5 comparison / export and stale worker result rejection",flush=True)
    tab("Aliot")
    assert page.evaluate("versionLabel()")=="V1"
    # Strongest single channel gives fixed peak height 75% at 100%, smaller at 10%.
    for v in ["V1","V2.5"]:
        select(v)
        result=page.evaluate("""()=>{let highest=0,index=0;for(let i=0;i<13;i++){const h=Array(13).fill(0);h[i]=100;state().levels=h;const a=graphData(),peak=plottedMax(a.wavelengthNm,a.aliot);if(peak>highest){highest=peak;index=i}}const h=Array(13).fill(0);h[index]=100;state().levels=h;const a=graphData(),max=displayAxis(a);h[index]=10;const b=graphData();return {top:highest/max,low:plottedMax(b.wavelengthNm,b.aliot)/displayAxis(b),fixed:displayAxis(b)===max}}""")
        assert math.isclose(result["top"],.75,rel_tol=1e-8),result
        assert result["low"]<.1 and result["fixed"],result
    print("PASS Aliot fixed strongest-channel 75% calibration in both versions",flush=True)
    tab("ATI T5")
    assert page.evaluate("versionLabel()")=="V1"
    assert page.evaluate("domain()")==[350,700]
    png()
    select("V2.5")
    png()
    print("PASS ATI both versions and PNG",flush=True)
    tab("Radion")
    for i,name in enumerate(["G6 Blue","G6 Pro","G5 Blue","G5 Pro"]):
        page.get_by_role("button",name=name,exact=True).click()
        page.wait_for_function("state().result!==null&&!state().error",timeout=120000)
        assert page.evaluate("versionLabel()")=="V1"
        assert page.evaluate("state().result.tableW<=98 && state().result.modelW<=98")
        assert page.locator("button").filter(has_text="Опорный спектр").count()==0
    png()
    select("V2.5")
    png()
    print("PASS all four Radion V1 adaptation, all controls, V2.5 PNG",flush=True)
    assert not errors,errors
    browser.close()
