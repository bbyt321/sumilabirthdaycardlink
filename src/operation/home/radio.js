// Loop a low-pass noise buffer with a slow swell on the game's audio bus.
function surf(context) {
  const buffer=context.createBuffer(1,8*12000,12000);
  const samples=buffer.getChannelData(0);
  let value=0;
  for(let i=0;i<samples.length;i++){
    const t=i/samples.length;
    value=.907*value+.093*(Math.random()*2-1);
    const swell=.34+.12*Math.cos(4*Math.PI*t)+.1*Math.sin(6*Math.PI*t);
    samples[i]=value*swell*Math.min(1,t*48,(1-t)*48);
  }
  const source=context.createBufferSource();
  source.buffer=buffer;
  source.loop=true;
  return source;
}

export class Radio {
  constructor(game) {
    this.game=game;
    this.muteButton=document.getElementById('audio-button');
    this.muteButton?.addEventListener('click',this.sync);
    document.addEventListener('visibilitychange',this.sync);
  }

  get muted() {
    const {audio,audioEnabled,state}=this.game;
    return audio.muted || audioEnabled===false || state.operation.audio===false;
  }

  sync=()=>{
    const {audio,state,time}=this.game;
    if(!state.operation.speaker || this.muted || document.hidden){
      this.stop();
      return;
    }
    if(!this.channel){
      audio.ensure?.();
      this.channel=audio;
      if(audio.context && audio.master){
        // Keep a separate gain for already scheduled bells when the radio stops.
        this.gain=audio.context.createGain();
        this.gain.connect(audio.master);
        this.source=surf(audio.context);
        this.source.connect(this.gain);
        this.source.start();
        this.channel=Object.create(audio);
        this.channel.master=this.gain;
      }
      this.nextChime=time;
    }
    if(state.operation.card==='framed' && time>=this.nextChime && this.game.festivals.finaleAt==null){
      this.channel.birthday(true);
      this.nextChime=time+32;
    }
  };

  stop() {
    if(!this.channel)return;
    this.source?.stop();
    this.source?.disconnect();
    this.gain?.disconnect();
    this.channel=this.gain=this.source=null;
  }

  dispose() {
    this.stop();
    this.muteButton?.removeEventListener('click',this.sync);
    document.removeEventListener('visibilitychange',this.sync);
  }
}
