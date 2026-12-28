"""Mobile Chromium test for physical-only V1 and real downloadable PNG."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import os
import tempfile

html = Path(__file__).resolve().parents[1] / "index.html"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width":393,"height":852},is_mobile=True,has_touch=True,device_scale_factor=2.75,accept_downloads=True,user_agent="Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
    page=context.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(html.as_uri())
    def wait():
        page.wait_for_function("state().result !== null && !state().error",timeout=120000)
    def tab(name):
        page.locator(".source-panel > .tabs").get_by_role("button",name=name,exact=True).click()
        if name!="Aliot":wait()
    def png():
        page.get_by_role("button",name="Сохранить PNG").click()
        assert page.locator("#pngPreview").is_visible()
        page.wait_for_function("document.querySelector('#pngImage').naturalWidth>0")
        assert page.locator("#pngOpen").get_attribute("href").startswith("blob:")
        with page.expect_download(timeout=15000) as dl:
            page.get_by_role("link",name="Скачать PNG").click()
        d=dl.value
        assert "-V1-B" in d.suggested_filename
        with tempfile.TemporaryDirectory() as tmp:
            f=Path(tmp)/"card.png";d.save_as(f)
            assert f.read_bytes()[:8]==b"\x89PNG\r\n\x1a\n"
            with Image.open(f) as im:
                assert im.width==1800 and im.height>1800
                im.verify()
        page.get_by_role("button",name="Закрыть").click()
    wait()
    assert not page.get_by_role("button",name="V2.5",exact=True).count()
    assert not page.get_by_role("button",name="Визуальный",exact=True).count()
    assert not page.get_by_role("button",name="Опорный спектр",exact=True).count()
    for name in ["G6 Blue","G6 Pro","G5 Blue","G5 Pro"]:
        page.get_by_role("button",name=name,exact=True).click();wait()
        assert page.evaluate("state().result.tableW<=98 && state().result.modelW<=98")
        assert page.locator(".source-panel input[data-channel]").count()>0
    png()
    tab("Orphek")
    assert page.evaluate("state().result.levels")==[7,37,62,98,45,38,11,44,81,32,33,17,1]
    assert abs(page.evaluate("state().result.modelW")-61.361300399)<.01
    assert [page.locator(".source-panel input[data-channel]").nth(i).get_attribute("aria-label") for i in range(6)]==["CH"+str(i+1) for i in range(6)]
    png()
    tab("ATI T5");assert page.evaluate("domain()")==[350,700];png()
    default=page.evaluate("state().result.levels")
    page.get_by_role("button",name="Добавить Aquablue Special",exact=True).tap();wait()
    assert page.evaluate("state().source")==[2,1,1,0,1]
    assert page.locator('.fixture-schematic').get_by_text('Aquablue Special × 1').is_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    png()
    page.get_by_role("button",name="Уменьшить Aquablue Special",exact=True).tap();wait()
    assert page.evaluate("state().result.levels")==default
    tab("Aliot");assert page.evaluate("state().manual");png()
    assert not errors,errors
    print("PASS V1 only; four Radion models, Orphek exact, ATI/Aliot, real mobile PNG downloads")
    browser.close()
