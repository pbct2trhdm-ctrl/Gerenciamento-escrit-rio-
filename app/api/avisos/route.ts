import { resumirAvisos } from "@/lib/avisos";

/** Contadores do menu e avisos do sino (relidos a cada troca de tela). */
export async function GET() {
  return Response.json(await resumirAvisos(), { headers: { "Cache-Control": "no-store" } });
}
