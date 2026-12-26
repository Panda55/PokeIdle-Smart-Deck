const {app,BrowserWindow,WebContentsView}=require('electron')
app.setPath('userData',process.env.LAB_DIR)
let win
app.whenReady().then(()=>{
 win=new BrowserWindow({width:960,height:600,x:0,y:0,frame:false})
 for(let i=0;i<4;i++){
  const v=new WebContentsView({webPreferences:{partition:'persist:bench'+i,backgroundThrottling:false,sandbox:true,contextIsolation:true,nodeIntegration:false}})
  win.contentView.addChildView(v)
  v.setBounds({x:i%2*480,y:Math.floor(i/2)*300,width:480,height:300})
  v.webContents.loadURL(process.env.LAB_URL+i)
 }
})
