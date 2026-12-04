import React from "react";
import {createContext,useContext,useEffect,useState} from 'react';
import {api} from '../api';
const AuthContext=createContext(null);
export function AuthProvider({children}){
 const [user,setUser]=useState(null),[ready,setReady]=useState(false);
 useEffect(()=>{if(localStorage.getItem('community_token'))api.get('/auth/me').then(r=>setUser(r.data.user)).catch(()=>localStorage.removeItem('community_token')).finally(()=>setReady(true));else setReady(true);},[]);
 const login=async(email,password)=>{const {data}=await api.post('/auth/login',{email,password});localStorage.setItem('community_token',data.token);setUser(data.user);};
 const register=async(name,email,password)=>{const {data}=await api.post('/auth/register',{name,email,password});localStorage.setItem('community_token',data.token);setUser(data.user);};
 const logout=()=>{localStorage.removeItem('community_token');setUser(null);};
 return <AuthContext.Provider value={{user,ready,login,register,logout,setUser}}>{children}</AuthContext.Provider>;
}
export const useAuth=()=>useContext(AuthContext);
