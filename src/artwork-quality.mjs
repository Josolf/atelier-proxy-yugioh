export function betterResolution(base, candidate) {
  return candidate.width >= base.width * 1.1 && candidate.height >= base.height * 1.1 &&
    candidate.width <= 8192 && candidate.height <= 8192 && candidate.width*candidate.height <= 24000000 &&
    Math.abs((candidate.width/candidate.height)/(base.width/base.height)-1) <= .002;
}
// Compare aligned RGB pixels, both globally and in small regions. Intentionally
// conservative: reject other artworks, crops, censorship and uncertain matches.
export function sameArtwork(a,b) {
  if(a.length !== b.length || a.length !== 48*48*4) return false;
  let total=0;
  for(let ty=0;ty<6;ty++) for(let tx=0;tx<6;tx++) {
    let error=0;
    for(let y=ty*8;y<(ty+1)*8;y++) for(let x=tx*8;x<(tx+1)*8;x++) {
      const i=(y*48+x)*4;
      if(a[i+3]<250 || b[i+3]<250) return false;
      for(let c=0;c<3;c++) error+=Math.abs(a[i+c]-b[i+c])/255;
    }
    if(error/(64*3)>.065) return false;
    total+=error;
  }
  return total/(48*48*3)<.025;
}
