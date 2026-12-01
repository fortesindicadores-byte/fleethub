-- Cadastro com unidade e perfil pedidos pela própria pessoa (Renan, 01/12/2026).
-- A tela de cadastro do hub grava o pedido aqui; nada é liberado sozinho: o admin confere na caixa
-- do usuário (Gerenciar Acessos), onde o pedido já vem marcado. Reexecutável.
alter table public.user_approvals add column if not exists unidade_pedida text;   -- siglas separadas por vírgula, ou CORPORATIVO
alter table public.user_approvals add column if not exists perfil_pedido  text;   -- Gestor de Frota, Time Frota, Administrador (corporativo)…

-- conferência
select count(*) as cadastros, count(unidade_pedida) as com_pedido from public.user_approvals;
