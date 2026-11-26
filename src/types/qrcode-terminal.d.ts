declare module 'qrcode-terminal/vendor/QRCode' {
  export default class QRCode {
    constructor(version:number, level:number);
    addData(text:string):void;
    make():void;
    modules:boolean[][];
  }
}
