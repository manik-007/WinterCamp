"""End-to-end smoke and policy checks. All records live in a temporary directory."""
import json,os,subprocess,tempfile,time,secrets,shutil,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

origin='http://127.0.0.1:38531'
headers={'Origin':origin}
content=json.loads(Path('content.json').read_text())
password=secrets.token_urlsafe(24)
def start():
 global process
 process=subprocess.Popen(['node','server.js'],env=env)
 for _ in range(80):
  if process.poll()!=None:raise RuntimeError('server failed')
  try:
   urllib.request.urlopen(origin+'/api/event').close()
   return
  except OSError:time.sleep(.15)
 raise RuntimeError('server not ready')
def check(res,n=200):
 assert res.status==n,(res.url,res.status,res.text()[:240])
 return res
def tests(p,tmp):
 global env
 db=tmp+'/test.db'
 Path(db).touch()
 env=dict(os.environ,DATABASE_URL='file:'+db,UPLOAD_DIR=tmp+'/uploads',ORIGIN=origin,PORT='38531',NODE_ENV='test',TEST_PASS=password)
 subprocess.run(['npx','prisma','migrate','deploy'],check=True,env=env)
 subprocess.run(['node','-e',"""const {db,init,defaults}=require('./base');(async()=>{
 await init()
 await db.eventSettings.update({where:{id:1},data:{config:{...defaults,startDate:'2099-01-02',endDate:'2099-01-08',registrationDeadline:'2099-01-01T23:59'}}})
 for(const role of ['SUPER_ADMIN','REVIEWER'])await db.adminUser.create({data:{role,email:role.toLowerCase()+'@example.org',name:'Tester',passwordHash:require('bcryptjs').hashSync(process.env.TEST_PASS,10)}})
 })()"""],env=env,check=True)
 start()
 def agent():return p.request.new_context(base_url=origin,extra_http_headers=headers)
 anon,admin,review=agent(),agent(),agent()
 api='/api/admin/'
 apps=api+'applications'
 check(anon.get(apps),401)
 for client,role in [(admin,'super_admin'),(review,'reviewer')]:
  check(client.post(api+'login',data=dict(email=role+'@example.org',password=password)))
 check(review.get(api+'settings'),403)
 check(review.get(api+'export'),403)
 check(admin.patch(api+'settings',headers={'Origin':'https://invalid.example'},data={}),403)
 for path in ['','/applications','/settings']:check(admin.get('/admin'+path))
 check(admin.patch(api+'settings',data={'answers':check(admin.get(api+'settings')).json()['answers']}))
 print('Session checks passed')
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'),args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':390,'height':850},reduced_motion='reduce')
 page.set_default_timeout(4000)
 page.on('pageerror',lambda e:print('JS error',e))
 page.on('response',lambda r:print('HTTP error',r.status,r.url) if r.status>=400 else None)
 page.goto(origin+'/register')
 revision=page.locator('#wizard').get_attribute('data-revision')
 payload={f['key']:([f['options'][0]] if f['multi'] else f['options'][0]) if f['options'] else 'Test' for f in content['fields']}
 payload.update(age=16,studentName='=Synthetic',guardianEmail='test@example.org',guardianPhone='+919999999999',permissions=[True]*5+[False]*3,revision=revision)
 def apply(data=payload,img=None):
  parts={'data':json.dumps(data)}
  if img:parts['portrait']={'name':'test.webp','mimeType':'image/webp','buffer':img}
  return anon.post('/api/register',multipart=parts)
 check(apply(dict(payload,age=17)),400)
 check(apply(dict(payload,permissions=[False]*8)),400)
 check(apply(img=b'abc'),400)
 check(apply(img=b'x'*3200000),400)
 for w in [390,1280]:
  page.set_viewport_size(dict(width=w,height=850))
  page.goto(origin+'/register')
  for step in range(6):
   assert page.evaluate('document.body.scrollWidth<=innerWidth')
   for f in content['fields']:
    if f['step']!=step:continue
    a=page.locator('[name='+f['key']+']').first
    if f['options']:a.check()
    else:a.fill(payload[f['key']]+(str(w) if f['key']=='studentName' else ''))
   if step==1:
    if w==390:page.set_input_files('#photo','public/chest.webp')
    else:page.locator('[name=avatar]').first.check()
   if step==5:
    for a in page.locator('[name=consent][required]').all():a.check()
   page.click('#next')
  page.wait_for_url('**/registration-success')
  assert 'Synthetic' not in page.inner_text('body')
 print('Registration passed')
 check(apply(),201)
 check(apply(),409)
 rows=check(admin.get(apps)).json()
 assert len(rows)==3
 process.terminate();process.wait();start()
 assert len(check(admin.get(apps)).json())==3
 assert check(admin.get(apps+'/'+next(x['id'] for x in rows if '1280' in x['studentName']))).json()['avatar']=='Young wizard'
 uid=next(x['id'] for x in rows if '390' in x['studentName'])
 url=apps+'/'+uid
 record=check(admin.get(url)).json()
 assert len(record['consents'])==8
 media=api+'media/'+record['picture']['id']
 check(anon.get(media),401)
 assert check(admin.get(media)).body()[:4]==b'RIFF'
 check(admin.get('/admin/applications/'+uid))
 page.goto(origin+'/admin/login')
 page.fill('[name=email]','super_admin@example.org')
 page.fill('[name=password]',password)
 page.click('button')
 page.wait_for_url('**/admin')
 for w in [320,1280]:
  page.set_viewport_size(dict(width=w,height=800))
  for path in ['/admin','/admin/settings','/admin/applications','/admin/applications/'+uid]:
   page.goto(origin+path)
   assert page.evaluate('document.body.scrollWidth<=innerWidth'),(w,path)
 page.fill('[name=note]','Browser note')
 page.get_by_text('Save note').click()
 page.get_by_text('Tester · Browser note').wait_for()
 check(review.patch(url,data={'guardianVerificationStatus':'VERIFIED'}),403)
 check(admin.patch(url,data={'status':'ACCEPTED'}),400)
 check(admin.patch(url,data={'guardianVerificationStatus':'VERIFIED'}))
 check(admin.patch(url,data={'status':'ACCEPTED','house':'Polaris','note':'Example'}))
 assert check(admin.get(api+'stats')).json()['totals']['Accepted']==1
 csv=check(admin.get(api+'export?house=Polaris')).text()
 assert "'=Synthetic" in csv and 'test@example' not in csv and 'Example' not in csv
 check(admin.patch(api+'settings',data={'capacity':1}))
 check(admin.patch(api+'settings',data={'capacity':0}),400)
 check(admin.get('/api/admin/media/not-an-id'),400)
 assert 'filled' in check(anon.get('/api/event')).json()['closed']
 check(review.delete(url),403)
 check(admin.patch(url,data={'withdraw':next(r['id'] for r in record['consents'] if r['granted'])}))
 assert check(admin.get(url)).json()['status']=='WITHDRAWN'
 check(admin.delete(url))
 assert not list(Path(tmp+'/uploads').iterdir())
 check(admin.patch(api+'settings',data={'registrationOpen':False}))
 assert 'closed' in check(anon.get('/api/event')).json()['closed']
 assert 'closed' in check(anon.get('/register')).text()
 check(admin.patch(api+'settings',data={'registrationOpen':True,'registrationDeadline':'2001-01-01T12:00'}))
 assert 'closed' in check(anon.get('/api/event')).json()['closed']
 check(admin.post(api+'logout'))
 check(admin.get(apps),401)
 browser.close()
 print('Persistence, review, CSV, permissions, withdrawal and deletion passed')
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as p:
 process=None
 try:tests(p,tmp)
 finally:
  if process:process.terminate();process.wait()
