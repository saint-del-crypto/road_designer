from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os,tempfile
with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':1440,'height':900})
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('dialog',lambda d: d.accept('10') if d.type=='prompt' else d.accept())
    p.goto(os.getenv('URL',(Path(__file__).resolve().parents[1]/'index.html').as_uri()))
    p.wait_for_timeout(350)
    p.screenshot(path=os.getenv('SHOT',temp+'/preview.png'))
    print(errors, p.locator('#count').inner_text(),flush=True)
    p.set_default_timeout(3000)
    def tool(name): p.click('[data-tool="'+name+'"]')
    def draw(*points):
        for x,y in points: p.mouse.click(x,y)
    def check(n): assert p.evaluate('items().length')==n,(n,errors)
    check(22)
    p.click('#new')
    p.locator('#file').set_input_files(os.getenv('SHOT',temp+'/preview.png'))
    p.wait_for_function('doc.w===1440')
    p.click('#scale')
    draw((400,400),(600,400))
    assert p.evaluate('Math.abs(doc.m*zoom-20)<.01')
    tool('road')
    draw((300,350),(580,350),(760,470))
    p.keyboard.press('Enter')
    check(1)
    tool('select')
    draw((460,370))
    p.locator('#props input').first.fill('6')
    p.keyboard.press('Tab')
    assert p.evaluate('items()[0].lanes')==6
    p.keyboard.press('Control+d')
    check(2)
    p.keyboard.press('Control+z')
    check(1)
    p.keyboard.press('Control+y')
    check(2)
    tool('arrow')
    draw((390,320))
    tool('cross')
    draw((800,240),(800,540))
    tool('area')
    draw((250,540),(300,520),(370,670))
    p.keyboard.press('Enter')
    check(5)
    p.click('#clone')
    tool('text')
    draw((400,400))
    check(6)
    p.select_option('#plan','0')
    check(5)
    p.wait_for_timeout(850)
    p.reload()
    p.wait_for_function('items().length===5')
    for fmt in ['PNG','SVG','JPG','DXF','roadtw']:
        with p.expect_download() as down:
            if fmt=='roadtw':p.click('#save')
            else:p.select_option('#export',label=fmt)
        path=Path(temp)/('test.'+fmt)
        down.value.save_as(path)
        assert path.stat().st_size>500
    data=json.loads(path.read_text())
    assert data['cal'] and len(data['plans'])==2
    p.click('#new')
    check(0)
    p.locator('#file').set_input_files(path)
    p.wait_for_function('items().length===5')
    p.select_option('#compare','1')
    assert p.locator('#swipe').is_visible()
    p.locator('#split').fill('33')
    assert abs(float(p.locator('#wipeLine').get_attribute('x1'))*p.evaluate('zoom')+p.evaluate('origin[0]')-p.locator('#board').bounding_box()['width']*.33)<1
    with p.expect_download() as down:
        p.select_option('#export',label='比較 PNG')
    assert Path(down.value.path()).stat().st_size>1000
    with p.expect_download() as down:
        p.select_option('#export',label='SVG')
    assert 'wipeLine' not in Path(down.value.path()).read_text()
    p.select_option('#compare','base')
    assert p.locator('#rawPhoto').get_attribute('href').startswith('data:image/')
    p.click('#closeCompare')
    p.click('#new')
    tool('junction')
    draw((600,410))
    check(21)
    p.click('#undo')
    check(0)
    tool('junction')
    p.locator('#props input[type=checkbox]').check()
    draw((600,410))
    check(16)
    p.click('#new')
    tool('arc')
    draw((350,400),(500,300),(650,400))
    check(1)
    tool('hatch')
    draw((350,480),(700,480),(580,630))
    p.keyboard.press('Enter')
    check(2)
    for t,y in [('island',220),('parking',260),('taper',690)]:
        tool(t)
        draw((300,y),(700,y))
    check(5)
    assert not p.locator('#drawing').locator('[points*="NaN"]').count()
    tool('line')
    draw((820,300),(950,300),(950,480))
    p.keyboard.press('Enter')
    tool('select')
    draw((880,300))
    p.get_by_label('圓角半徑 (m)').fill('2')
    p.keyboard.press('Tab')
    assert p.evaluate('items().at(-1).radius')==2
    assert len(p.locator('[data-id="5"] polyline').get_attribute('points').split())>5
    p.wait_for_timeout(850)
    p.reload()
    p.wait_for_function('items().length===6')
    # Validate preview switches without modifying original data or export coordinates.
    p.click('#new')
    from base64 import b64decode
    png=p.evaluate('''() => {
        const c=document.createElement("canvas");c.width=5000;c.height=1100;
        const ctx=c.getContext("2d");ctx.fillStyle="#558899";ctx.fillRect(0,0,c.width,c.height);
        return c.toDataURL();
    }''')
    test_image=Path(temp)/'large.png'
    test_image.write_bytes(b64decode(png.split(',')[1]))
    p.locator('#file').set_input_files(test_image)
    p.wait_for_function('document.querySelector("#quality").textContent.includes("快速預覽")')
    assert p.locator('#photo').get_attribute('href')!=png
    with p.expect_download() as down:
        p.select_option('#export',label='SVG')
    assert png in Path(down.value.path()).read_text()
    for _ in range(5): p.click('#plus')
    assert p.locator('#photo').get_attribute('href')==png
    p.click('#new')
    tool('road')
    draw((400,700),(400,160))
    p.keyboard.press('Enter')
    tool('arrow')
    draw((416,610))
    tool('select')
    draw((416,610))
    p.get_by_role('button',name='沿車道排列').click()
    check(5)
    p.click('#undo')
    check(2)
    p.click('#new')
    tool('line')
    draw((350,330),(600,330))
    p.click('#finish')
    draw((350,420),(570,490))
    p.keyboard.press('Control+z')
    check(1)
    assert p.evaluate('draft.length')==1
    p.keyboard.press('Control+y')
    p.click('[data-show="6"]')
    assert p.evaluate('draft.length')==2
    with p.expect_download() as down:
        p.click('#save')
    unfinished=Path(temp)/'unfinished.roadtw'
    down.value.save_as(unfinished)
    assert len(json.loads(unfinished.read_text())['unfinished']['p'])==2
    p.wait_for_function('persisted===revision')
    p.reload()
    p.wait_for_function('draft.length===2')
    p.click('#finish')
    check(2)
    p.locator('#file').set_input_files(unfinished)
    p.wait_for_function('draft.length===2')
    p.click('#cancelDraft')
    check(1)
    p.click('#plus')
    z=p.evaluate('zoom')
    p.set_viewport_size({'width':1280,'height':720})
    p.wait_for_timeout(150)
    assert p.evaluate('zoom')==z
    p.click('#fit')
    tool('select')
    def point():
        return p.evaluate("""() => {
           const a=items()[0].p, r=board.getBoundingClientRect()
           return [r.x+origin[0]+(a[0][0]+a[1][0])*zoom/2,r.y+origin[1]+a[0][1]*zoom]
        }""")
    x,y=point()
    draw((x,y+4))
    assert p.evaluate('sel')==0
    initial=p.evaluate('items()[0].p')
    p.mouse.move(x,y)
    p.mouse.down()
    p.mouse.move(x+60,y+60,steps=4)
    assert p.evaluate('items()[0].p')!=initial
    p.keyboard.press('Escape')
    p.mouse.up()
    assert p.evaluate('items()[0].p')==initial
    p.mouse.move(x,y)
    p.mouse.down()
    p.mouse.move(x+60,y+60,steps=3)
    p.mouse.up()
    assert p.evaluate('items()[0].p')!=initial
    p.keyboard.press('Control+z')
    assert p.evaluate('items()[0].p')==initial
    p.click('[data-lock="3"]')
    draw((x,y))
    assert p.evaluate('sel')==-1
    p.click('[data-lock="3"]')
    p.locator('#file').set_input_files({'name':'broken.roadtw','mimeType':'application/json',
        'buffer':json.dumps(dict(data,image='data:image/png;base64,AAAA')).encode()})
    p.wait_for_timeout(300)
    check(1)
    assert p.evaluate('items()[0].p')==initial
    for size in [(1024,640),(1366,768),(1920,1080)]:
        p.set_viewport_size({'width':size[0],'height':size[1]})
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert p.evaluate('document.querySelector("#board").clientHeight>0')
    assert not errors,errors
    browser.close()
    print('browser tests passed')
