import test from 'node:test';
import assert from 'node:assert/strict';
import {totalCuotas,periodo,mesesDe,superpuesto} from './cuotas.mjs';

test('Cuotas en centavos, separador local y tope de caja',()=>{
  assert.equal(totalCuotas('1234,56',3),3703.68);
  assert.equal(totalCuotas('0.10',3),0.30);
  for(const n of ['0','1.222','NaN','2e3','-1','9999999999.99']) assert.equal(totalCuotas(n,2),0);
});
test('Períodos completos, incluidos el cambio de año y febrero',()=>{
  assert.deepEqual(mesesDe('2027-12-01',3),['2027-12','2028-01','2028-02']);
  assert.equal(periodo('2027-12',2),'12/2027 a 01/2028');
  assert.equal(periodo('2027-04',1),'04/2027');
});
test('Una coincidencia bloquea el lote, salvo recibos anulados',()=>{
  const pagos=[{desde:'2027-12-01',meses:2,anulado:false},{desde:'2027-11-01',meses:1,anulado:true}];
  assert.equal(superpuesto(pagos,'2027-11',2),'2027-12');
  assert.equal(superpuesto(pagos,'2028-01',1),'2028-01');
  assert.equal(superpuesto(pagos,'2027-11',1),undefined);
});
