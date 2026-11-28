import { OrderResultPage } from "@/components/commerce";
export const dynamic = "force-dynamic";
export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{kind?:string}>}){ const [{id},{kind}]=await Promise.all([params,searchParams]); return <OrderResultPage id={id} inquiry={kind==="inquiry"}/>; }
