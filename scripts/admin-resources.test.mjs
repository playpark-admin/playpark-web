import assert from 'node:assert/strict';
import test from 'node:test';
import {groupResources} from '../src/js/admin-resources.mjs';
const sheet='https://docs.google.com/spreadsheets/d/demo/edit';
test('one card groups tabs across categories and keeps range-specific links',()=>{
 const links=[['Quiz','Sheet',sheet+'#gid=8'],['Quiz','Sheet',sheet+'?gid=8'],
 ['Subset','A',sheet+'?gid=8#range=A2'],['Other tab','B',sheet+'#gid=9']];
 const result=groupResources([['Test',links.slice(0,1)],['Another',links.slice(1)]]);
 assert.equal(result.length,1);
 assert.deepEqual(result[0][1][0].links.map(t=>t.href),[links[0][2],links[2][2],links[3][2]]);
});
test('keep distinct playlists, web sections and old magazine aliases',()=>{
 const root='https://www.youtube.com/playlist?list=';
 const result=groupResources([['Video',[['A','First',root+'a'],['B','Second',root+'b'],['Name','More',root+'a']]],
 ['Magazine',[['Web','Issue','https://hockeyto-collab.github.io/playpark/'],['New','Issue','https://playpark.app/magazine/vol01/'],['Article','Feature','https://playpark.app/magazine/vol01/#daily-editorial']]]]);
 assert.deepEqual(result.map(g=>g[1].length),[2,2]);
 assert.match(result[0][1][0].detail,/More/);
});
test('omit invalid sources and do not mutate server data',()=>{
 const data=[['Admin',[null,['Bad','','javascript:alert(1)'],['Bad','','https://docs.google.com.evil.test/']]]];
 const copy=structuredClone(data);
 assert.deepEqual(groupResources(data),[]);assert.deepEqual(copy,data);
});
test('show the scope of the quiz book and preserve all three entry points',()=>{
 const items=['파크골프 퀴즈 DB','파크골프 마스터','파크 플레이어 문항'].map((title,n)=>[title,'',sheet+'#gid='+n]);
 const book=groupResources([['운영 자료',items]])[0][1][0];
 assert.match(book.detail,/18홀/);assert.deepEqual(book.links.map(e=>e.label),['OX 퀴즈','18홀 퀴즈','미니게임']);
});
