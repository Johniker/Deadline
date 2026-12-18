// Loaded only inside the packaged app.
document.addEventListener('deadlane-back',event=>{
  const modal=document.querySelector('dialog[open]');
  if(modal){
    event.preventDefault();
    if(modal.requestClose)modal.requestClose();
    else if(modal.dispatchEvent(new Event('cancel',{cancelable:true})))modal.close();
    return;
  }
  for(const id of ['bestiary-back','resume','back-menu','pause']){
    const button=document.getElementById(id);
    if(button&&button.getClientRects().length){
      event.preventDefault();
      button.click();
      return;
    }
  }
});
